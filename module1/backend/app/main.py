from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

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
    return {
        "result": f"Fake generated response for: {request.prompt}",
    }
