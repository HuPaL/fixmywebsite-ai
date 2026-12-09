-- Private bucket for page screenshots.
-- No policies on storage.objects are added: only the service role can access
-- the files, and the server hands out signed URLs after checking ownership.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'screenshots',
  'screenshots',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;
