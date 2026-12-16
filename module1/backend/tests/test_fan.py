import time
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import constants, fan as fan_module, main
from app.fan import FanController, find_candidate_ports


class FakeSerial:
    """Stands in for serial.Serial. Greets like the real sketch does."""

    instances: list["FakeSerial"] = []
    greet = True
    fail_on_write = False

    def __init__(self, port, baud, timeout=None, write_timeout=None):
        self.port = port
        self.baud = baud
        self.writes: list[str] = []
        self.closed = False
        self._pending = b"Kommandoer:\n" if FakeSerial.greet else b""
        FakeSerial.instances.append(self)

    @property
    def in_waiting(self) -> int:
        return len(self._pending)

    def read(self, size=1) -> bytes:
        if not self._pending:
            time.sleep(0.005)
            return b""
        data, self._pending = self._pending[:size], self._pending[size:]
        return data

    def write(self, data: bytes) -> None:
        if FakeSerial.fail_on_write:
            raise fan_module.serial.SerialException("device unplugged")
        self.writes.append(data.decode().strip())

    def flush(self) -> None:
        pass

    def close(self) -> None:
        self.closed = True


def port_info(device, *, vid=None, description="n/a"):
    return SimpleNamespace(
        device=device,
        vid=vid,
        description=description,
        manufacturer=None,
        product=None,
    )


@pytest.fixture(autouse=True)
def fake_serial(monkeypatch):
    FakeSerial.instances = []
    FakeSerial.greet = True
    FakeSerial.fail_on_write = False
    monkeypatch.setattr(fan_module.serial, "Serial", FakeSerial)
    monkeypatch.setattr(fan_module, "BOOT_WAIT_SECONDS", 0.3)
    monkeypatch.setattr(
        fan_module.list_ports,
        "comports",
        lambda: [
            port_info("/dev/cu.Bluetooth-Incoming-Port"),
            port_info("/dev/cu.usbmodem1101", vid=0x2341, description="Arduino Uno"),
        ],
    )


def connected_controller(**kwargs) -> FanController:
    controller = FanController(**kwargs)
    assert controller._connect()
    assert controller._apply_target()
    return controller


def last_serial() -> FakeSerial:
    return FakeSerial.instances[-1]


# ---------- Effort to speed mapping ----------
def test_every_task_effort_label_has_a_fan_speed():
    for task in constants.ALLOWED_TASKS.values():
        assert task["effort_label"] in constants.FAN_SPEED_BY_EFFORT


def test_tiny_effort_is_half_speed_and_heavy_effort_is_full_speed():
    assert constants.FAN_SPEED_BY_EFFORT["Tiny effort"] == 50
    assert constants.FAN_SPEED_BY_EFFORT["Heavy effort"] == 100
    assert constants.FAN_DEFAULT_PERCENT == 10


# ---------- Port detection ----------
def test_auto_detect_ignores_non_arduino_ports():
    assert find_candidate_ports() == [("/dev/cu.usbmodem1101", True)]


def test_auto_detect_skips_tty_duplicates_on_macos(monkeypatch):
    monkeypatch.setattr(fan_module.sys, "platform", "darwin")
    monkeypatch.setattr(
        fan_module.list_ports,
        "comports",
        lambda: [
            port_info("/dev/tty.usbmodem1101", vid=0x2341),
            port_info("/dev/cu.usbmodem1101", vid=0x2341),
        ],
    )

    assert find_candidate_ports() == [("/dev/cu.usbmodem1101", True)]


def test_auto_detect_prefers_known_arduino_over_generic_serial(monkeypatch):
    monkeypatch.setattr(
        fan_module.list_ports,
        "comports",
        lambda: [
            port_info("/dev/ttyUSB0"),
            port_info("/dev/ttyACM0", vid=0x2341),
        ],
    )

    assert find_candidate_ports() == [
        ("/dev/ttyACM0", True),
        ("/dev/ttyUSB0", False),
    ]


# ---------- Connecting ----------
def test_connect_starts_fan_at_default_speed():
    controller = connected_controller(default_percent=10)

    assert last_serial().port == "/dev/cu.usbmodem1101"
    assert last_serial().baud == 9600
    # Speed first, then "on", because the sketch stores the speed while off.
    assert last_serial().writes == ["10", "on"]
    assert controller._fan_on


def test_manual_port_override_is_used_without_scanning(monkeypatch):
    monkeypatch.setattr(fan_module.list_ports, "comports", lambda: [])

    controller = connected_controller(port="COM7")

    assert last_serial().port == "COM7"
    assert controller._fan_on


def test_connect_fails_quietly_when_no_arduino_is_plugged_in(monkeypatch):
    monkeypatch.setattr(fan_module.list_ports, "comports", lambda: [])

    assert FanController()._connect() is False
    assert FakeSerial.instances == []


def test_connect_uses_known_arduino_even_if_greeting_is_missed():
    FakeSerial.greet = False

    controller = FanController()

    assert controller._connect()
    assert last_serial().port == "/dev/cu.usbmodem1101"


def test_connect_refuses_unknown_port_without_greeting(monkeypatch):
    FakeSerial.greet = False
    monkeypatch.setattr(
        fan_module.list_ports,
        "comports",
        lambda: [port_info("/dev/ttyUSB0")],
    )

    assert FanController()._connect() is False
    assert last_serial().closed
    assert last_serial().writes == []


# ---------- Effort behaviour ----------
def test_effort_raises_speed_then_returns_to_default():
    controller = connected_controller(default_percent=10)
    ser = last_serial()

    with controller.effort(100):
        assert controller.target_percent() == 100
        controller._apply_target()
        assert ser.writes[-1] == "100"

    assert controller.target_percent() == 10
    controller._apply_target()
    assert ser.writes[-1] == "10"
    assert ser.writes.count("on") == 1


def test_fan_returns_to_default_when_the_request_fails():
    controller = connected_controller(default_percent=10)

    with pytest.raises(RuntimeError):
        with controller.effort(100):
            raise RuntimeError("OpenAI failed")

    assert controller.target_percent() == 10


def test_overlapping_requests_follow_the_highest_effort():
    controller = connected_controller(default_percent=10)

    with controller.effort(50):
        with controller.effort(100):
            assert controller.target_percent() == 100
        # The heavy request is done, the light one is still running.
        assert controller.target_percent() == 50

    assert controller.target_percent() == 10


def test_unchanged_speed_is_not_resent():
    controller = connected_controller(default_percent=10)
    ser = last_serial()
    before = list(ser.writes)

    controller._apply_target()
    controller._apply_target()

    assert ser.writes == before


def test_speed_is_clamped_to_zero_to_hundred():
    controller = connected_controller(default_percent=10)

    with controller.effort(250):
        assert controller.target_percent() == 100


# ---------- Failure handling ----------
def test_broken_connection_is_reported_and_reconnect_restores_speed():
    controller = connected_controller(default_percent=10)

    FakeSerial.fail_on_write = True
    with controller.effort(75):
        assert controller._apply_target() is False

    controller._disconnect()
    FakeSerial.fail_on_write = False
    assert controller._connect()

    with controller.effort(75):
        assert controller._apply_target()
        assert last_serial().writes == ["75", "on"]


def test_effort_works_when_fan_was_never_started():
    controller = FanController()

    with controller.effort(100):
        assert controller.target_percent() == 100

    assert FakeSerial.instances == []


# ---------- Background thread ----------
def wait_until(condition, timeout=3.0):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if condition():
            return True
        time.sleep(0.01)
    return False


def test_background_thread_follows_effort_and_turns_fan_off_on_stop(monkeypatch):
    monkeypatch.setattr(fan_module, "POLL_INTERVAL_SECONDS", 0.05)
    controller = FanController(default_percent=10)

    controller.start()
    try:
        assert wait_until(lambda: FakeSerial.instances and FakeSerial.instances[-1].writes == ["10", "on"])
        ser = last_serial()

        with controller.effort(100):
            assert wait_until(lambda: ser.writes[-1] == "100")

        assert wait_until(lambda: ser.writes[-1] == "10")
    finally:
        controller.stop()

    assert ser.writes[-1] == "off"
    assert ser.closed


def test_disabled_controller_never_opens_a_port():
    controller = FanController(enabled=False)

    controller.start()
    with controller.effort(100):
        pass
    controller.stop()

    assert FakeSerial.instances == []


def test_from_env_reads_port_and_disable_flag(monkeypatch):
    monkeypatch.setenv("FAN_SERIAL_PORT", "/dev/ttyACM9")
    monkeypatch.setenv("FAN_ENABLED", "false")

    controller = FanController.from_env(default_percent=10)

    assert controller._port_override == "/dev/ttyACM9"
    assert controller._enabled is False


# ---------- Integration with /generate ----------
class FakeResponses:
    def __init__(self, observed_percents):
        self.observed_percents = observed_percents

    def create(self, **kwargs):
        # Record what the fan wants while the model is "thinking".
        self.observed_percents.append(main.fan.target_percent())
        return SimpleNamespace(output_text="Hello", impacts=None)


@pytest.mark.parametrize(
    ("task_id", "expected_percent"),
    [("poem", 50), ("report", 100)],
)
def test_generate_runs_fan_during_the_request_only(
    monkeypatch, task_id, expected_percent
):
    observed: list[int] = []

    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setattr(
        main, "OpenAI", lambda: SimpleNamespace(responses=FakeResponses(observed))
    )
    monkeypatch.setattr(main, "store_generated_content", lambda **kwargs: "x.txt")

    response = TestClient(main.app).post(
        "/generate",
        json={"task_id": task_id, "subject": constants.SUBJECTS[0]},
    )

    assert response.status_code == 200
    assert observed == [expected_percent]
    assert main.fan.target_percent() == constants.FAN_DEFAULT_PERCENT


def test_generate_returns_fan_to_default_when_openai_fails(monkeypatch):
    class Failing:
        def create(self, **kwargs):
            raise RuntimeError("boom")

    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setattr(main, "OpenAI", lambda: SimpleNamespace(responses=Failing()))

    response = TestClient(main.app).post(
        "/generate",
        json={"task_id": "report", "subject": constants.SUBJECTS[0]},
    )

    assert response.status_code == 502
    assert main.fan.target_percent() == constants.FAN_DEFAULT_PERCENT
