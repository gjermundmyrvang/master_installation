"""Fan control over serial, driven by how heavy the current prompt is.

The Arduino (relay_switch.ino) understands three kinds of line commands:

    on      switch the relay on and run at the stored speed
    off     cut the power to the fan
    0-100   set the speed in percent

This module keeps one serial connection open for the lifetime of the backend
(opening the port resets the Arduino, so we must not reconnect per request) and
sets the fan speed from a small background thread. Requests only update a
target value, so they never wait for the serial port and can never fail
because of it. If the Arduino is missing, the backend works exactly as before.

Usage:

    with fan.effort(75):
        ...slow work...

While at least one request is inside such a block the fan runs at the highest
requested speed. When the last one leaves, it returns to the default speed.
"""

from __future__ import annotations

import logging
import os
import sys
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager

import serial
from serial.tools import list_ports

# uvicorn configures this logger, so messages show up in the server output.
log = logging.getLogger("uvicorn.error")

BAUD = 9600  # must match Serial.begin() in relay_switch.ino
BOOT_WAIT_SECONDS = 4.0  # the Arduino restarts when the port is opened
RECONNECT_INTERVAL_SECONDS = 5.0
POLL_INTERVAL_SECONDS = 1.0
BOOT_BANNER = "kommandoer"  # first line the sketch prints in setup()

# USB vendor IDs used by Arduino boards and the common USB-serial chips on clones.
ARDUINO_VENDOR_IDS = {
    0x2341,  # Arduino
    0x2A03,  # Arduino (dog hunter)
    0x1B4F,  # SparkFun
    0x1A86,  # WCH CH340 (many clones)
    0x0403,  # FTDI
    0x10C4,  # Silicon Labs CP210x
}
SERIAL_NAME_HINTS = ("usbmodem", "usbserial", "ttyACM", "ttyUSB")


def _clamp_percent(value: int) -> int:
    return max(0, min(100, int(value)))


def find_candidate_ports() -> list[tuple[str, bool]]:
    """Return (device, looks_like_arduino) pairs, best guess first."""
    candidates: list[tuple[int, str, bool]] = []

    for port in list_ports.comports():
        device = port.device

        # On macOS every USB serial port shows up twice. The /dev/cu.* one is
        # the right one to open, the /dev/tty.* one can block.
        if sys.platform == "darwin" and device.startswith("/dev/tty."):
            continue

        description = " ".join(
            str(part or "")
            for part in (port.description, port.manufacturer, port.product)
        ).lower()
        strong = port.vid in ARDUINO_VENDOR_IDS or "arduino" in description
        weak = any(hint in device for hint in SERIAL_NAME_HINTS)

        if strong or weak:
            candidates.append((0 if strong else 1, device, strong))

    candidates.sort()
    return [(device, strong) for _, device, strong in candidates]


class FanController:
    def __init__(
        self,
        *,
        default_percent: int = 10,
        port: str | None = None,
        baud: int = BAUD,
        enabled: bool = True,
    ) -> None:
        self.default_percent = _clamp_percent(default_percent)
        self._port_override = port or None
        self._baud = baud
        self._enabled = enabled

        self._lock = threading.Lock()
        self._active: dict[object, int] = {}

        self._wake = threading.Event()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

        # Only touched by the background thread.
        self._ser: serial.Serial | None = None
        self._fan_on = False
        self._applied: int | None = None
        self._last_message: str | None = None

    @classmethod
    def from_env(cls, *, default_percent: int) -> FanController:
        """Read FAN_ENABLED and FAN_SERIAL_PORT from the environment."""
        enabled = os.getenv("FAN_ENABLED", "true").strip().lower() not in {
            "0",
            "false",
            "no",
            "off",
        }
        port = os.getenv("FAN_SERIAL_PORT", "").strip() or None
        return cls(default_percent=default_percent, port=port, enabled=enabled)

    # ---------- Public API ----------
    def start(self) -> None:
        if not self._enabled:
            log.info("Fan control is disabled (FAN_ENABLED=false).")
            return
        if self._thread is not None:
            return

        self._stop.clear()
        self._thread = threading.Thread(
            target=self._run, name="fan-controller", daemon=True
        )
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        if self._thread is not None:
            self._thread.join(timeout=BOOT_WAIT_SECONDS + 2)
            self._thread = None

    def target_percent(self) -> int:
        """Highest speed any running request wants, or the default."""
        with self._lock:
            return max(self._active.values(), default=self.default_percent)

    @contextmanager
    def effort(self, percent: int) -> Iterator[None]:
        """Run the fan at `percent` for the duration of the with block.

        Several requests can overlap. The fan then follows the highest one and
        only returns to the default when the last request has finished.
        """
        token = object()

        with self._lock:
            self._active[token] = _clamp_percent(percent)
        self._wake.set()

        try:
            yield
        finally:
            with self._lock:
                self._active.pop(token, None)
            self._wake.set()

    # ---------- Background thread ----------
    def _run(self) -> None:
        try:
            while not self._stop.is_set():
                if self._ser is None and not self._connect():
                    self._stop.wait(RECONNECT_INTERVAL_SECONDS)
                    continue

                if not self._apply_target():
                    self._disconnect()
                    self._stop.wait(RECONNECT_INTERVAL_SECONDS)
                    continue

                self._wake.wait(POLL_INTERVAL_SECONDS)
                self._wake.clear()
        finally:
            self._shutdown()

    def _apply_target(self) -> bool:
        """Send the target speed if it changed. False means the link is broken."""
        assert self._ser is not None
        target = self.target_percent()

        try:
            # Discard what the Arduino printed. Reading also raises if the
            # board was unplugged, so a dead link is noticed within a second.
            waiting = self._ser.in_waiting
            if waiting:
                self._ser.read(waiting)

            if target != self._applied or not self._fan_on:
                self._write(str(target))
                if not self._fan_on:
                    self._write("on")
                    self._fan_on = True
                self._applied = target
                log.info("Fan set to %d%%", target)
        except (serial.SerialException, OSError) as error:
            self._note(f"Lost connection to the fan controller: {error}", warn=True)
            return False

        return True

    def _write(self, command: str) -> None:
        assert self._ser is not None
        self._ser.write((command + "\n").encode("ascii"))
        self._ser.flush()

    # ---------- Connection handling ----------
    def _connect(self) -> bool:
        if self._port_override:
            candidates = [(self._port_override, True)]
        else:
            candidates = find_candidate_ports()

        if not candidates:
            self._note("Fan controller not found. Is the Arduino plugged in?")
            return False

        fallback: serial.Serial | None = None

        for device, strong in candidates:
            try:
                ser = serial.Serial(device, self._baud, timeout=0.2, write_timeout=1.0)
            except (serial.SerialException, OSError) as error:
                self._note(f"Could not open {device}: {error}")
                continue

            if self._wait_for_banner(ser):
                if fallback is not None:
                    self._close(fallback)
                self._adopt(ser, device)
                return True

            # No greeting from the sketch. Keep the first plausible Arduino as
            # a fallback in case the greeting was simply missed.
            if strong and fallback is None:
                fallback = ser
            else:
                self._close(ser)

        if fallback is not None:
            log.warning(
                "No greeting from the Arduino sketch on %s. Using it anyway. "
                "Set FAN_SERIAL_PORT if this is the wrong device.",
                fallback.port,
            )
            self._adopt(fallback, fallback.port)
            return True

        self._note("No port answered like the fan controller.")
        return False

    def _wait_for_banner(self, ser: serial.Serial) -> bool:
        """Opening the port restarts the Arduino. Wait for its greeting."""
        deadline = time.monotonic() + BOOT_WAIT_SECONDS
        received = ""

        try:
            while time.monotonic() < deadline and not self._stop.is_set():
                data = ser.read(64)
                if not data:
                    continue
                received += data.decode("utf-8", errors="replace").lower()
                if BOOT_BANNER in received:
                    return True
        except (serial.SerialException, OSError):
            return False

        return False

    def _adopt(self, ser: serial.Serial, device: str) -> None:
        self._ser = ser
        self._fan_on = False  # a freshly started Arduino has the relay off
        self._applied = None
        self._last_message = None
        log.info("Fan controller connected on %s", device)

    def _disconnect(self) -> None:
        if self._ser is not None:
            self._close(self._ser)
        self._ser = None
        self._fan_on = False
        self._applied = None

    def _shutdown(self) -> None:
        if self._ser is not None:
            try:
                self._write("off")
            except (serial.SerialException, OSError):
                pass
        self._disconnect()

    @staticmethod
    def _close(ser: serial.Serial) -> None:
        try:
            ser.close()
        except (serial.SerialException, OSError):
            pass

    def _note(self, message: str, *, warn: bool = False) -> None:
        """Log a connection problem once, not every few seconds."""
        if message == self._last_message:
            return
        self._last_message = message
        (log.warning if warn else log.info)(message)
