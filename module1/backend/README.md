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
