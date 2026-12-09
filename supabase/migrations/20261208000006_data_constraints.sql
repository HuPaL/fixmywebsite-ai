-- Users can write their own rows directly, so the database has to bound and
-- validate untrusted values. These checks are defense in depth: they do not
-- replace validation in the server and the worker.
-- If existing rows violate a constraint, the migration fails and changes nothing.

alter table public.audits
  add column scoring_version text
    constraint audits_scoring_version_check
    check (char_length(scoring_version) between 1 and 50),
  -- Whitespace and control characters are stripped by URL parsers, which would
  -- otherwise allow the userinfo check to be bypassed.
  add constraint audits_url_no_whitespace_check
    check (url !~ '[[:space:][:cntrl:]]'),
  -- Extra slashes after the scheme are ignored by URL parsers.
  add constraint audits_url_no_userinfo_check
    check (url !~* '^https?://[/\\]*[^/?#]*@'),
  add constraint audits_error_code_format_check
    check (error_code ~ '^[a-z0-9_]+$'),
  add constraint audits_error_code_only_when_failed_check
    check (error_code is null or status = 'failed'),
  add constraint audits_finished_at_matches_status_check
    check ((status in ('completed', 'failed')) = (finished_at is not null));

-- Screenshot paths are later signed by the server. The character allow list
-- rejects percent-encoded dots and backslashes, which URL parsers would
-- resolve as path traversal.
alter table public.audit_pages
  add constraint audit_pages_url_http_check
    check (url ~* '^https?://'),
  add constraint audit_pages_url_no_whitespace_check
    check (url !~ '[[:space:][:cntrl:]]'),
  add constraint audit_pages_url_no_userinfo_check
    check (url !~* '^https?://[/\\]*[^/?#]*@'),
  add constraint audit_pages_title_length_check
    check (char_length(title) <= 1000),
  add constraint audit_pages_desktop_screenshot_path_check
    check (
      starts_with(desktop_screenshot_path, audit_id::text || '/')
      and strpos(desktop_screenshot_path, '..') = 0
      and desktop_screenshot_path ~ '^[A-Za-z0-9._/-]+$'
      and char_length(desktop_screenshot_path) <= 512
    ),
  add constraint audit_pages_mobile_screenshot_path_check
    check (
      starts_with(mobile_screenshot_path, audit_id::text || '/')
      and strpos(mobile_screenshot_path, '..') = 0
      and mobile_screenshot_path ~ '^[A-Za-z0-9._/-]+$'
      and char_length(mobile_screenshot_path) <= 512
    );

alter table public.audit_issues
  add constraint audit_issues_description_length_check
    check (char_length(description) between 1 and 5000),
  add constraint audit_issues_recommendation_length_check
    check (char_length(recommendation) between 1 and 5000),
  add constraint audit_issues_evidence_check
    check (jsonb_typeof(evidence) = 'object' and octet_length(evidence::text) <= 16384);

alter table public.audit_jobs
  add constraint audit_jobs_last_error_length_check
    check (char_length(last_error) <= 2000),
  add constraint audit_jobs_locked_by_length_check
    check (char_length(locked_by) <= 200),
  add constraint audit_jobs_attempts_within_max_check
    check (attempts <= max_attempts),
  add constraint audit_jobs_lock_matches_status_check
    check ((status = 'running') = (locked_at is not null));

-- Used to find jobs whose worker stopped responding.
create index audit_jobs_running_locked_at_idx
  on public.audit_jobs (locked_at)
  where status = 'running';

-- Enforce the bucket settings even if the bucket already existed.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'screenshots',
  'screenshots',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
