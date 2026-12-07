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
    prompt: str


@app.post("/generate")
def generate_prompt(request: GenerateRequest) -> dict[str, str]:
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="OPENAI_API_KEY is not configured on the server.",
        )

    try:
        client = OpenAI()

        response = client.responses.create(
            model="gpt-4.1-mini",
            input=request.prompt,
        )

        return {"result": response.output_text}
    except Exception as error:
        # Log technical details server-side, but do not return them to the browser.
        print(f"OpenAI generation failed: {error}")
        raise HTTPException(
            status_code=502,
            detail="The AI service could not generate a response.",
        ) from error
