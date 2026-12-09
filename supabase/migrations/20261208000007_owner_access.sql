-- Access model: signed-in users can read and write their own data.
-- audit_usage is read-only for them, audit_jobs is not accessible at all,
-- and anonymous users have no access.

-- Users now insert audits themselves but have no access to audit_jobs.
alter function public.enqueue_audit_job() security definer;
alter function public.enqueue_audit_job() set search_path = '';
revoke execute on function public.enqueue_audit_job() from public, anon, authenticated;

revoke all on table
  public.profiles,
  public.audits,
  public.audit_pages,
  public.audit_issues,
  public.generated_fixes,
  public.audit_usage,
  public.audit_jobs
from anon, authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.audits,
  public.audit_pages,
  public.audit_issues,
  public.generated_fixes
to authenticated;

grant select on table public.audit_usage to authenticated;

-- SELECT policies for profiles, audits, audit_pages and audit_issues already
-- exist from earlier migrations.

create policy "Users can create their own profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Users can delete their own profile"
  on public.profiles for delete to authenticated
  using (id = (select auth.uid()));

create policy "Users can create their own audits"
  on public.audits for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their own audits"
  on public.audits for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can delete their own audits"
  on public.audits for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can create pages of their own audits"
  on public.audit_pages for insert to authenticated
  with check (
    exists (
      select 1 from public.audits
      where audits.id = audit_pages.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can update pages of their own audits"
  on public.audit_pages for update to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = audit_pages.audit_id
        and audits.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.audits
      where audits.id = audit_pages.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can delete pages of their own audits"
  on public.audit_pages for delete to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = audit_pages.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can create issues of their own audits"
  on public.audit_issues for insert to authenticated
  with check (
    exists (
      select 1 from public.audits
      where audits.id = audit_issues.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can update issues of their own audits"
  on public.audit_issues for update to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = audit_issues.audit_id
        and audits.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.audits
      where audits.id = audit_issues.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can delete issues of their own audits"
  on public.audit_issues for delete to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = audit_issues.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can read fixes of their own audits"
  on public.generated_fixes for select to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = generated_fixes.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can create fixes of their own audits"
  on public.generated_fixes for insert to authenticated
  with check (
    exists (
      select 1 from public.audits
      where audits.id = generated_fixes.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can update fixes of their own audits"
  on public.generated_fixes for update to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = generated_fixes.audit_id
        and audits.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.audits
      where audits.id = generated_fixes.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can delete fixes of their own audits"
  on public.generated_fixes for delete to authenticated
  using (
    exists (
      select 1 from public.audits
      where audits.id = generated_fixes.audit_id
        and audits.user_id = (select auth.uid())
    )
  );

create policy "Users can read their own usage"
  on public.audit_usage for select to authenticated
  using (user_id = (select auth.uid()));

-- Future objects are private until a migration grants access explicitly.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;
-- The built-in EXECUTE grant to PUBLIC can only be revoked globally,
-- not per schema.
alter default privileges for role postgres
  revoke execute on functions from public;
