import pytest

from app.main import build_prompt


def test_build_prompt_accepts_allowed_task_and_subject() -> None:
    prompt = build_prompt("image", "a cat reading in a library")

    assert prompt == "Generate an image of a cat reading in a library"


def test_build_prompt_rejects_unknown_task() -> None:
    with pytest.raises(ValueError, match="Unknown task"):
        build_prompt("does-not-exist", "anything")


def test_build_prompt_rejects_subject_not_in_selected_task() -> None:
    with pytest.raises(ValueError, match="not allowed"):
        build_prompt("image", "a healthy weekday dinner")
