-- Access model: signed-in users can only read their own data.
-- All writes go through the server or the worker using the service role.

alter table public.profiles enable row level security;
alter table public.audits enable row level security;
alter table public.audit_pages enable row level security;
alter table public.findings enable row level security;
alter table public.audit_jobs enable row level security;

-- Supabase may grant broad default privileges on new tables, so reset them.
revoke all on table
  public.profiles,
  public.audits,
  public.audit_pages,
  public.findings,
  public.audit_jobs
from anon, authenticated;

grant select on table
  public.profiles,
  public.audits,
  public.audit_pages,
  public.findings
to authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.audits,
  public.audit_pages,
  public.findings,
  public.audit_jobs
to service_role;

revoke execute on function
  public.set_updated_at(),
  public.handle_new_user(),
  public.enqueue_audit_job()
from public, anon, authenticated;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Users can read their own audits"
  on public.audits for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can read pages of their own audits"
  on public.audit_pages for select to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = audit_pages.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can read findings of their own audits"
  on public.findings for select to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = findings.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

-- audit_jobs intentionally has no policies: it is internal to the server.
