import pytest
from fastapi.testclient import TestClient

from app import main
from app.main import build_prompt, store_generated_content


@pytest.fixture
def client():
    return TestClient(main.app)


def test_build_prompt_accepts_allowed_task_and_subject():
    prompt = main.build_prompt(
        "report",
        "how cities can reduce transport-related emissions",
    )

    assert "how cities can reduce transport-related emissions" in prompt
    assert "structured report" in prompt.lower()
    assert "approximately 3,000 words" in prompt


def test_build_prompt_rejects_unknown_task():
    with pytest.raises(ValueError, match="Unsupported task ID"):
        main.build_prompt("unknown", "some subject")


def test_build_prompt_rejects_subject_not_in_selected_task():
    with pytest.raises(ValueError, match="Unsupported subject for task ID"):
        main.build_prompt(
            "email",
            "how cities can reduce transport-related emissions",
        )


class FakeStorageBucket:
    def __init__(self, *, insert_should_fail: bool = False) -> None:
        self.uploaded_paths: list[str] = []
        self.removed_paths: list[str] = []

    def upload(
        self,
        path: str,
        content: bytes,
        file_options: dict[str, str],
    ) -> None:
        self.uploaded_paths.append(path)

    def remove(self, paths: list[str]) -> None:
        self.removed_paths.extend(paths)


class FakeStorage:
    def __init__(self, bucket: FakeStorageBucket) -> None:
        self.bucket = bucket

    def from_(self, bucket_name: str) -> FakeStorageBucket:
        assert bucket_name == "generated-images"
        return self.bucket


class FakeTable:
    def __init__(self, *, should_fail: bool = False) -> None:
        self.should_fail = should_fail
        self.rows: list[dict[str, str]] = []

    def insert(self, row: dict[str, str]) -> "FakeTable":
        if self.should_fail:
            raise RuntimeError("Database insert failed")

        self.rows.append(row)
        return self

    def execute(self) -> None:
        return None


class FakeSupabaseClient:
    def __init__(self, *, table_should_fail: bool = False) -> None:
        self.bucket = FakeStorageBucket()
        self.storage = FakeStorage(self.bucket)
        self.generated_items = FakeTable(should_fail=table_should_fail)

    def table(self, table_name: str) -> FakeTable:
        assert table_name == "generated_items"
        return self.generated_items


def test_store_generated_content_uploads_file_and_inserts_metadata(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_supabase = FakeSupabaseClient()

    monkeypatch.setattr(main, "get_supabase_client", lambda: fake_supabase)

    storage_path = store_generated_content(
        task_id="email",
        subject="following up after a job interview",
        model=main.MODEL_NAME,
        content=b"Hello",
        content_type="text/plain; charset=utf-8",
        file_extension="txt",
    )

    assert storage_path.startswith("email/")
    assert storage_path.endswith(".txt")
    assert fake_supabase.bucket.uploaded_paths == [storage_path]
    assert fake_supabase.bucket.removed_paths == []

    assert fake_supabase.generated_items.rows == [
        {
            "task_id": "email",
            "subject": "following up after a job interview",
            "model": "gpt-6-astra",
            "content_type": "text/plain; charset=utf-8",
            "storage_path": storage_path,
        },
    ]


def test_store_generated_content_removes_file_if_metadata_insert_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_supabase = FakeSupabaseClient(table_should_fail=True)

    monkeypatch.setattr(main, "get_supabase_client", lambda: fake_supabase)

    with pytest.raises(RuntimeError, match="metadata insert failed"):
        store_generated_content(
            task_id="image",
            subject="a cat reading in a library",
            model=main.MODEL_NAME,
            content=b"fake image bytes",
            content_type="image/png",
            file_extension="png",
        )

    assert len(fake_supabase.bucket.uploaded_paths) == 1
    assert fake_supabase.bucket.removed_paths == fake_supabase.bucket.uploaded_paths


def test_generate_rejects_removed_image_task(client):
    response = client.post(
        "/generate",
        json={
            "task_id": "image",
            "subject": "a cat reading in a library",
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Unsupported task ID: image"


def test_get_tasks_returns_effort_label_and_instruction(client):
    response = client.get("/tasks")

    assert response.status_code == 200

    tasks = response.json()
    report = next(task for task in tasks if task["id"] == "report")

    assert report["effortLabel"] == "Heavy effort"
    assert report["instruction"] == "Write a detailed report about"
    assert "max_output_tokens" not in report


class FakeTextResponse:
    output_text = "Generated report text."


class FakeResponses:
    def __init__(self) -> None:
        self.create_calls: list[dict[str, object]] = []

    def create(self, **kwargs: object) -> FakeTextResponse:
        self.create_calls.append(kwargs)
        return FakeTextResponse()


class FakeOpenAIClient:
    def __init__(self) -> None:
        self.responses = FakeResponses()


def test_generate_report_uses_server_controlled_token_limit(
    client,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_openai_client = FakeOpenAIClient()
    stored_items: list[dict[str, object]] = []

    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setattr(main, "OpenAI", lambda: fake_openai_client)

    def fake_store_generated_content(**kwargs: object) -> str:
        stored_items.append(kwargs)
        return "report/test.txt"

    monkeypatch.setattr(
        main,
        "store_generated_content",
        fake_store_generated_content,
    )

    response = client.post(
        "/generate",
        json={
            "task_id": "report",
            "subject": "how cities can reduce transport-related emissions",
            "model": "gpt-6-astra",
        },
    )

    assert response.status_code == 200
    assert response.json() == {
        "status": "stored",
        "model": main.MODEL_NAME,
    }

    assert len(fake_openai_client.responses.create_calls) == 1

    create_call = fake_openai_client.responses.create_calls[0]

    assert create_call["model"] == main.MODEL_NAME
    assert create_call["max_output_tokens"] == 5_000
    assert "approximately 3,000 words" in str(create_call["input"])

    assert stored_items == [
        {
            "task_id": "report",
            "subject": "how cities can reduce transport-related emissions",
            "model": "gpt-6-astra",
            "content": b"Generated report text.",
            "content_type": "text/plain; charset=utf-8",
            "file_extension": "txt",
        }
    ]
