-- Rename findings to audit_issues. Everything is renamed in place, so existing
-- rows, the source column and the composite foreign key to audit_pages are kept.

alter table public.findings rename to audit_issues;

alter type public.finding_category rename to issue_category;
alter type public.finding_severity rename to issue_severity;
alter type public.finding_source rename to issue_source;
alter type public.finding_confidence rename to issue_confidence;

-- Renaming a primary key or unique constraint also renames its index.
-- A loop is used because newer PostgreSQL versions also name not-null
-- constraints, while older ones do not.
do $$
declare
  old_name text;
begin
  for old_name in
    select conname from pg_catalog.pg_constraint
    where conrelid = 'public.audit_issues'::regclass
      and starts_with(conname, 'findings_')
  loop
    execute format(
      'alter table public.audit_issues rename constraint %I to %I',
      old_name,
      'audit_issues_' || substr(old_name, length('findings_') + 1)
    );
  end loop;
end;
$$;

alter index public.findings_audit_id_severity_idx rename to audit_issues_audit_id_severity_idx;
alter index public.findings_page_id_idx rename to audit_issues_page_id_idx;

alter policy "Users can read findings of their own audits"
  on public.audit_issues
  rename to "Users can read issues of their own audits";

-- Target of the composite foreign key in generated_fixes.
alter table public.audit_issues
  add constraint audit_issues_id_audit_id_key unique (id, audit_id);

-- updated_at for the tables that did not have it. Existing rows keep their
-- creation time. The triggers are created after the backfill on purpose.
alter table public.audit_pages add column updated_at timestamptz not null default now();
alter table public.audit_issues add column updated_at timestamptz not null default now();

update public.audit_pages set updated_at = created_at;
update public.audit_issues set updated_at = created_at;

create trigger audit_pages_set_updated_at
  before update on public.audit_pages
  for each row execute function public.set_updated_at();

create trigger audit_issues_set_updated_at
  before update on public.audit_issues
  for each row execute function public.set_updated_at();
