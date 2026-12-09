-- AI-generated code fixes and the append-only usage ledger.
-- RLS is enabled and client privileges are revoked here, together with table
-- creation. Grants and policies are added in the access control migration.

create table public.generated_fixes (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits (id) on delete cascade,
  issue_id uuid not null,
  language text not null
    check (language in ('html', 'css', 'javascript', 'typescript', 'vue', 'other')),
  original_code text check (char_length(original_code) <= 20000),
  fixed_code text not null check (char_length(fixed_code) between 1 and 20000),
  explanation text not null check (char_length(explanation) between 1 and 5000),
  model text not null check (char_length(model) between 1 and 100),
  prompt_version text not null check (char_length(prompt_version) between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A fix can only point to an issue of the same audit.
  foreign key (issue_id, audit_id)
    references public.audit_issues (id, audit_id) on delete cascade
);

create index generated_fixes_issue_id_created_at_idx
  on public.generated_fixes (issue_id, created_at desc);
create index generated_fixes_audit_id_idx on public.generated_fixes (audit_id);

create trigger generated_fixes_set_updated_at
  before update on public.generated_fixes
  for each row execute function public.set_updated_at();

-- Target of the composite foreign key in audit_usage.
alter table public.audits
  add constraint audits_id_user_id_key unique (id, user_id);

create type public.usage_kind as enum ('audit_created', 'ai_request');

create table public.audit_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Null once the audit is deleted: the usage record itself must survive.
  audit_id uuid,
  kind public.usage_kind not null,
  operation text check (char_length(operation) between 1 and 50),
  model text check (char_length(model) between 1 and 100),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cache_creation_input_tokens integer not null default 0
    check (cache_creation_input_tokens >= 0),
  cache_read_input_tokens integer not null default 0
    check (cache_read_input_tokens >= 0),
  -- NaN compares greater than any number, so it has to be rejected explicitly.
  estimated_cost_usd numeric(12, 6) not null default 0
    check (estimated_cost_usd >= 0 and estimated_cost_usd <> 'NaN'),
  succeeded boolean not null default true,
  created_at timestamptz not null default now(),
  constraint audit_usage_kind_fields_check check (
    case kind
      when 'ai_request' then model is not null and operation is not null
      when 'audit_created' then
        model is null
        and operation is null
        and input_tokens = 0
        and output_tokens = 0
        and cache_creation_input_tokens = 0
        and cache_read_input_tokens = 0
        and estimated_cost_usd = 0
    end
  ),
  -- Usage can only reference an audit of the same user.
  foreign key (audit_id, user_id)
    references public.audits (id, user_id) on delete set null (audit_id)
);

create index audit_usage_user_id_kind_created_at_idx
  on public.audit_usage (user_id, kind, created_at);
create index audit_usage_audit_id_idx on public.audit_usage (audit_id);
create unique index audit_usage_audit_created_key
  on public.audit_usage (audit_id)
  where kind = 'audit_created';

alter table public.generated_fixes enable row level security;
alter table public.audit_usage enable row level security;

revoke all on table public.generated_fixes, public.audit_usage from anon, authenticated;

grant select, insert, update, delete on table public.generated_fixes to service_role;

-- Append-only, also for the server. Referential actions (cascade, set null)
-- run with the table owner's privileges and keep working.
revoke update, delete, truncate on table public.audit_usage from service_role;
grant select, insert on table public.audit_usage to service_role;

-- Security definer: users who insert audits cannot write to audit_usage.
-- created_at is deliberately not copied from the audit, because the client
-- controls that value and could backdate it to get around limits.
create function public.record_audit_usage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_usage (user_id, audit_id, kind)
  values (new.user_id, new.id, 'audit_created');
  return new;
end;
$$;

revoke execute on function public.record_audit_usage() from public, anon, authenticated;

create trigger audits_record_usage
  after insert on public.audits
  for each row execute function public.record_audit_usage();

-- Backfill audits created before the ledger existed. Only the service role
-- could write them, so their creation time can be trusted.
insert into public.audit_usage (user_id, audit_id, kind, created_at)
select user_id, id, 'audit_created', created_at
from public.audits;
