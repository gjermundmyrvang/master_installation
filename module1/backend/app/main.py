from dotenv import load_dotenv
import base64
import os
from uuid import uuid4
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from openai import OpenAI
from supabase import Client, create_client

load_dotenv()


app = FastAPI(title="Prompt Device API")

# Vite normally runs on port 5173 during development.
# This permits only that local frontend to call this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=[],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


class GenerateRequest(BaseModel):
    task_id: str
    subject: str


ALLOWED_TASKS: dict[str, dict[str, object]] = {
    "email": {
        "effort_label": "Easy effort",
        "instruction": "Draft an email about",
        "subjects": [
            "setting up a meeting next week to discuss a project",
            "following up after a job interview",
            "requesting feedback on a report",
            "thanking a colleague for their help",
        ],
        "max_output_tokens": 500,
    },
    "ideas": {
        "effort_label": "Medium effort",
        "instruction": "What are some ideas for",
        "subjects": [
            "a healthy weekday dinner",
            "a team-building activity",
            "a student project about climate change",
            "making a small apartment feel more spacious",
        ],
        "max_output_tokens": 1_200,
    },
    "report": {
        "effort_label": "Heavy effort",
        "instruction": "Write a detailed report about",
        "subjects": [
            "how cities can reduce transport-related emissions",
            "the opportunities and limitations of renewable energy",
            "how universities can reduce food waste",
            "the social and environmental effects of fast fashion",
        ],
        "max_output_tokens": 5_000,
    },
}

MODEL_NAME = "gpt-6-astra"


BUCKET_NAME = "generated-images"


def get_supabase_client() -> Client:
    supabase_url = os.getenv("SUPABASE_URL")
    supabase_service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not supabase_url or not supabase_service_role_key:
        raise RuntimeError("Supabase is not configured on the server.")

    return create_client(supabase_url, supabase_service_role_key)


def store_generated_content(
    *,
    task_id: str,
    subject: str,
    model: str,
    content: bytes,
    content_type: str,
    file_extension: str,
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
            },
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

    if subject not in task["subjects"]:
        raise ValueError(f"Unsupported subject for task ID: {task_id}")

    if task_id == "email":
        return (
            "Draft a professional email about the following topic. "
            "Include a subject line, greeting, concise body, and closing.\n\n"
            f"Topic: {subject}"
        )

    if task_id == "ideas":
        return (
            "Provide ten distinct, practical ideas for the following topic. "
            "Give each idea a short explanation.\n\n"
            f"Topic: {subject}"
        )

    if task_id == "report":
        return (
            "Write a detailed, structured report of approximately 3,000 words "
            "about the following topic. Include a title, introduction, "
            "clear section headings, a conclusion, and a short limitations "
            "section. Do not invent sources, citations, statistics, or "
            "research. If factual support would normally require a source, "
            "describe it generally rather than inventing one.\n\n"
            f"Topic: {subject}"
        )

    raise ValueError(f"Unsupported task ID: {task_id}")


@app.post("/generate")
def generate_prompt(request: GenerateRequest) -> dict[str, str]:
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

    try:
        openai_client = OpenAI()

        text_response = openai_client.responses.create(
            model=MODEL_NAME,
            input=prompt,
            max_output_tokens=max_output_tokens,
        )

        generated_text = text_response.output_text

        if not generated_text:
            raise RuntimeError("Text service returned no generated text.")

        store_generated_content(
            task_id=request.task_id,
            subject=request.subject,
            model=MODEL_NAME,
            content=generated_text.encode("utf-8"),
            content_type="text/plain; charset=utf-8",
            file_extension="txt",
        )

        return {
            "status": "stored",
            "model": MODEL_NAME,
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
            "subjects": task["subjects"],
        }
        for task_id, task in ALLOWED_TASKS.items()
    ]
