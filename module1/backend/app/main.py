from dotenv import load_dotenv
import os
from contextlib import asynccontextmanager
from uuid import uuid4
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from ecologits import EcoLogits
from openai import OpenAI
from supabase import Client, create_client

from app.constants import *
from app.fan import FanController

load_dotenv()

EcoLogits.init(
    providers="openai",
    electricity_mix_zone="NOR",
)

# Controls the Arduino fan. Reads FAN_ENABLED and FAN_SERIAL_PORT from .env.
fan = FanController.from_env(default_percent=FAN_DEFAULT_PERCENT)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    fan.start()
    try:
        yield
    finally:
        fan.stop()


app = FastAPI(title="Prompt Device API", lifespan=lifespan)

# Vite normally runs on port 5173 during development.
# This permits only that local frontend to call this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGIN,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=[],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


class ImpactRange(BaseModel):
    min: float
    max: float
    unit: str


class ImpactEstimates(BaseModel):
    energy: ImpactRange | None
    gwp: ImpactRange | None
    wcf: ImpactRange | None


class GenerateResponse(BaseModel):
    status: str
    model: str
    impacts: ImpactEstimates


class GenerateRequest(BaseModel):
    task_id: str
    subject: str


def get_supabase_client() -> Client:
    supabase_url = os.getenv("SUPABASE_URL")
    supabase_service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not supabase_url or not supabase_service_role_key:
        raise RuntimeError("Supabase is not configured on the server.")

    return create_client(supabase_url, supabase_service_role_key)


def get_range_value(
    impact_estimate: dict[str, object],
    metric_name: str,
    bound: str,
) -> float | None:
    metric = impact_estimate.get(metric_name)

    if not isinstance(metric, dict):
        return None

    value = metric.get(bound)

    return float(value) if isinstance(value, int | float) else None


def store_generated_content(
    *,
    task_id: str,
    subject: str,
    model: str,
    content: bytes,
    content_type: str,
    file_extension: str,
    impact_estimate: dict[str, object],
    impact_estimation_method: str,
) -> str:
    supabase = get_supabase_client()

    storage_path = f"{task_id}/{uuid4()}.{file_extension}"

    supabase.storage.from_(BUCKET_NAME).upload(
        storage_path,
        content,
        file_options={
            "content-type": content_type,
            "upsert": "false",
        },
    )

    try:
        supabase.table("generated_items").insert(
            {
                "task_id": task_id,
                "subject": subject,
                "model": model,
                "content_type": content_type,
                "storage_path": storage_path,
                "energy_kwh_min": get_range_value(impact_estimate, "energy", "min"),
                "energy_kwh_max": get_range_value(impact_estimate, "energy", "max"),
                "gwp_kgco2eq_min": get_range_value(impact_estimate, "gwp", "min"),
                "gwp_kgco2eq_max": get_range_value(impact_estimate, "gwp", "max"),
                "wcf_liters_min": get_range_value(impact_estimate, "wcf", "min"),
                "wcf_liters_max": get_range_value(impact_estimate, "wcf", "max"),
                "impact_estimate": impact_estimate,
                "impact_estimation_method": impact_estimation_method,
            }
        ).execute()
    except Exception as error:
        try:
            supabase.storage.from_(BUCKET_NAME).remove([storage_path])
        except Exception as cleanup_error:
            print(
                "Could not clean up orphaned Storage object "
                f"{storage_path}: {cleanup_error}",
            )

        raise RuntimeError(
            f"Supabase metadata insert failed after upload: {error}"
        ) from error

    return storage_path


def build_prompt(task_id: str, subject: str) -> str:
    task = ALLOWED_TASKS.get(task_id)

    if task is None:
        raise ValueError(f"Unsupported task ID: {task_id}")

    if subject not in SUBJECTS:
        raise ValueError(f"Unsupported subject: {subject}")

    return str(task["prompt"]).format(subject=subject)


def get_impact_estimates(text_response: object) -> dict[str, object]:
    impacts = getattr(text_response, "impacts", None)

    def get_metric(metric_name: str) -> dict[str, object] | None:
        metric = getattr(impacts, metric_name, None)

        if metric is None:
            return None

        value = getattr(metric, "value", None)

        if value is None:
            return None

        minimum = getattr(value, "min", None)
        maximum = getattr(value, "max", None)
        unit = getattr(metric, "unit", None)

        if minimum is None or maximum is None or unit is None:
            return None

        return {
            "min": minimum,
            "max": maximum,
            "unit": unit,
        }

    if impacts is None:
        return {
            "energy": None,
            "gwp": None,
            "wcf": None,
        }

    return {
        "energy": get_metric("energy"),
        "gwp": get_metric("gwp"),
        "wcf": get_metric("wcf"),
    }


@app.post("/generate", response_model=GenerateResponse)
def generate_prompt(request: GenerateRequest) -> GenerateResponse:
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="OPENAI_API_KEY is not configured on the server.",
        )

    try:
        prompt = build_prompt(request.task_id, request.subject)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    task = ALLOWED_TASKS[request.task_id]
    max_output_tokens = int(task["max_output_tokens"])
    fan_percent = FAN_SPEED_BY_EFFORT.get(
        str(task["effort_label"]), FAN_DEFAULT_PERCENT
    )

    try:
        openai_client = OpenAI()

        # The fan runs at the task's speed until the response is back, and
        # returns to the default afterwards, also if the request fails.
        with fan.effort(fan_percent):
            text_response = openai_client.responses.create(
                model=MODEL_NAME,
                input=prompt,
                max_output_tokens=max_output_tokens,
            )

        generated_text = text_response.output_text
        impact_estimates = get_impact_estimates(text_response)

        if not generated_text:
            raise RuntimeError("Text service returned no generated text.")

        store_generated_content(
            task_id=request.task_id,
            subject=request.subject,
            model=MODEL_NAME,
            content=generated_text.encode("utf-8"),
            content_type="text/plain; charset=utf-8",
            file_extension="txt",
            impact_estimate=impact_estimates,
            impact_estimation_method=IMPACT_ESTIMATION_METHOD,
        )

        return {
            "status": "stored",
            "model": MODEL_NAME,
            "impacts": impact_estimates,
        }
    except Exception as error:
        # Keep technical details in server logs only.
        print(f"Generation or Supabase storage failed: {error}")

        raise HTTPException(
            status_code=502,
            detail="The request could not be completed. Please try again.",
        ) from error


@app.get("/tasks")
def get_tasks() -> list[dict[str, object]]:
    return [
        {
            "id": task_id,
            "effortLabel": task["effort_label"],
            "instruction": task["instruction"],
            "subjects": SUBJECTS,
        }
        for task_id, task in ALLOWED_TASKS.items()
    ]
