from dotenv import load_dotenv
import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from openai import OpenAI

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


@app.post("/generate")
def generate_prompt(request: GenerateRequest) -> dict[str, str]:
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="OPENAI_API_KEY is not configured on the server.",
        )

    task = ALLOWED_TASKS.get(request.task_id)

    if task is None:
        raise HTTPException(status_code=400, detail="Unknown task.")

    allowed_subjects = task["subjects"]

    if request.subject not in allowed_subjects:
        raise HTTPException(
            status_code=400,
            detail="This subject is not allowed for the selected task.",
        )

    prompt = f"{task['instruction']} {request.subject}"

    try:
        client = OpenAI()

        response = client.responses.create(
            model="gpt-4.1-mini",
            input=prompt,
        )

        return {"result": response.output_text}
    except Exception as error:
        print(f"OpenAI generation failed: {error}")
        raise HTTPException(
            status_code=502,
            detail="The AI service could not generate a response.",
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
