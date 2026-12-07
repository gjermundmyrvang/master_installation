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
    "image": {
        "instruction": "Generate an image of",
        "subjects": {
            "a cat reading in a library",
            "a dog wearing a raincoat",
            "an astronaut walking through a forest",
            "a futuristic city floating above the ocean",
        },
    },
    "email": {
        "instruction": "Draft an email about",
        "subjects": {
            "setting up a meeting next week to discuss a project",
            "following up after a job interview",
            "requesting feedback on a report",
            "thanking a colleague for their help",
        },
    },
    "ideas": {
        "instruction": "What are some ideas for",
        "subjects": {
            "a healthy weekday dinner",
            "a team-building activity",
            "a student project about climate change",
            "making a small apartment feel more spacious",
        },
    },
}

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
        raise ValueError("Unknown task.")

    allowed_subjects = task["subjects"]

    if subject not in allowed_subjects:
        raise ValueError("This subject is not allowed for the selected task.")

    return f"{task['instruction']} {subject}"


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

    try:
        openai_client = OpenAI()

        if request.task_id == "image":
            image_response = openai_client.images.generate(
                model="gpt-image-2",
                prompt=prompt,
                size="1024x1024",
            )

            image_base64 = image_response.data[0].b64_json

            if not image_base64:
                raise RuntimeError("Image service returned no image data.")

            image_bytes = base64.b64decode(image_base64)

            store_generated_content(
                task_id=request.task_id,
                subject=request.subject,
                content=image_bytes,
                content_type="image/png",
                file_extension="png",
            )
        else:
            text_response = openai_client.responses.create(
                model="gpt-4.1-mini",
                input=prompt,
            )

            generated_text = text_response.output_text

            if not generated_text:
                raise RuntimeError("Text service returned no generated text.")

            store_generated_content(
                task_id=request.task_id,
                subject=request.subject,
                content=generated_text.encode("utf-8"),
                content_type="text/plain; charset=utf-8",
                file_extension="txt",
            )

        return {"status": "stored"}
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
            "label": task["instruction"],
            "subjects": sorted(task["subjects"]),
        }
        for task_id, task in ALLOWED_TASKS.items()
    ]
