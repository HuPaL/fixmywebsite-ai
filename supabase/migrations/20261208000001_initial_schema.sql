-- Initial schema: profiles, audits, audit pages, findings and the job queue.

create type public.audit_status as enum ('queued', 'running', 'completed', 'failed');
create type public.job_status as enum ('queued', 'running', 'done', 'failed');
create type public.finding_category as enum ('seo', 'performance', 'accessibility', 'ux');
-- Declared from most to least severe, so "order by severity" lists critical first.
create type public.finding_severity as enum ('critical', 'high', 'medium', 'low');
create type public.finding_source as enum ('verified', 'ai_observation');
create type public.finding_confidence as enum ('high', 'medium', 'low');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Basic shape check only. SSRF validation belongs to the server and the worker.
  url text not null check (url ~* '^https?://' and char_length(url) <= 2048),
  status public.audit_status not null default 'queued',
  score_overall smallint check (score_overall between 0 and 100),
  score_seo smallint check (score_seo between 0 and 100),
  score_performance smallint check (score_performance between 0 and 100),
  score_accessibility smallint check (score_accessibility between 0 and 100),
  score_ux smallint check (score_ux between 0 and 100),
  error_code text check (char_length(error_code) <= 100),
  -- Set only while the report is shared publicly.
  share_token text unique check (char_length(share_token) between 32 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index audits_user_id_created_at_idx on public.audits (user_id, created_at desc);

create table public.audit_pages (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits (id) on delete cascade,
  url text not null check (char_length(url) <= 2048),
  http_status smallint check (http_status between 100 and 599),
  title text,
  desktop_screenshot_path text,
  mobile_screenshot_path text,
  created_at timestamptz not null default now(),
  unique (audit_id, url),
  -- Target of the composite foreign key in findings.
  unique (id, audit_id)
);

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits (id) on delete cascade,
  -- Null for findings that apply to the whole site.
  page_id uuid,
  category public.finding_category not null,
  severity public.finding_severity not null,
  source public.finding_source not null,
  confidence public.finding_confidence not null,
  title text not null check (char_length(title) between 1 and 300),
  description text not null,
  evidence jsonb not null,
  recommendation text not null,
  -- Stable hash of the finding, used to prevent duplicates within an audit.
  fingerprint text not null check (char_length(fingerprint) between 1 and 128),
  created_at timestamptz not null default now(),
  unique (audit_id, fingerprint),
  -- A finding can only point to a page of the same audit.
  foreign key (page_id, audit_id)
    references public.audit_pages (id, audit_id) on delete cascade
);

create index findings_audit_id_severity_idx on public.findings (audit_id, severity);
create index findings_page_id_idx on public.findings (page_id);

create table public.audit_jobs (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null unique references public.audits (id) on delete cascade,
  status public.job_status not null default 'queued',
  attempts smallint not null default 0 check (attempts >= 0),
  max_attempts smallint not null default 3 check (max_attempts > 0),
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index audit_jobs_queued_run_after_idx
  on public.audit_jobs (run_after)
  where status = 'queued';

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger audits_set_updated_at
  before update on public.audits
  for each row execute function public.set_updated_at();

create trigger audit_jobs_set_updated_at
  before update on public.audit_jobs
  for each row execute function public.set_updated_at();

-- Security definer: the auth service role has no privileges on public.profiles.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- User metadata is client-controlled, so it is truncated before storing.
  insert into public.profiles (id, display_name)
  values (new.id, left(new.raw_user_meta_data ->> 'display_name', 100));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- The job is created in the same transaction as the audit.
create function public.enqueue_audit_job()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.audit_jobs (audit_id) values (new.id);
  return new;
end;
$$;

create trigger audits_enqueue_job
  after insert on public.audits
  for each row execute function public.enqueue_audit_job();
