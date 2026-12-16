with the virtual environment active:

```
python -m uvicorn app.main:app --reload
```

Supabase resources

- Bucket: generated-images (private)
- Table: public.generated_items (RLS enabled)

generated_items fields

- id: UUID primary key
- task_id: selected generator task
- subject: selected approved subject
- content_type: object MIME type
- storage_path: private Supabase Storage path
- created_at: creation timestamp

Fan control

The backend drives the Arduino fan (see relay_switch.ino) while a prompt is
being generated. The fan idles at 10 percent. When /generate is called it runs
at a speed based on the task's effort_label until the response is back, then
returns to 10 percent.

- Tiny effort: 50 percent
- Easy effort: 62 percent
- Light effort: 75 percent
- Medium effort: 88 percent
- Heavy effort: 100 percent

The speeds are set in FAN_SPEED_BY_EFFORT in app/constants.py.

The Arduino is found automatically over USB. To pick the port yourself, set
FAN_SERIAL_PORT in .env (for example /dev/cu.usbmodem1101, /dev/ttyACM0 or
COM3). Set FAN_ENABLED=false to run without the fan. If the Arduino is not
plugged in, the backend still works and retries every few seconds.

Notes

- Start the backend after plugging in the Arduino, and keep only one backend
  process running. Only one program can use the serial port at a time, so close
  the Arduino IDE Serial Monitor first.
- Opening the port restarts the Arduino, so the fan starts a second or two
  after the backend starts.
- When the backend stops, the fan is switched off.
