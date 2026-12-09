-- Guards for the access model in which users write their own audits directly.

-- Security invoker on purpose: current_user must be the role that runs the write.
create function public.guard_audit_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- A client-chosen id could reclaim the id of a deleted audit, together
    -- with any storage objects left under it.
    new.id := gen_random_uuid();

    if new.share_token is not null then
      raise exception 'share_token can only be set by the server'
        using errcode = 'insufficient_privilege';
    end if;
  else
    if new.id <> old.id then
      raise exception 'audit id cannot be changed'
        using errcode = 'insufficient_privilege';
    end if;

    -- Clearing the token (unsharing) stays allowed.
    if new.share_token is not null and new.share_token is distinct from old.share_token then
      raise exception 'share_token can only be set by the server'
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  return new;
end;
$$;

create trigger audits_guard_columns
  before insert or update on public.audits
  for each row execute function public.guard_audit_columns();

-- Limits per user: 3 queued or running audits, 20 audits per rolling 24 hours.
-- Counted from audit_jobs and audit_usage, which users cannot write.
create function public.enforce_audit_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Serializes concurrent inserts of the same user until commit.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('audit_limits:' || new.user_id::text, 0)
  );

  if (
    select count(*)
    from public.audit_jobs
    join public.audits on audits.id = audit_jobs.audit_id
    where audits.user_id = new.user_id
      and audit_jobs.status in ('queued', 'running')
  ) > 3 then
    raise exception 'audit_limit_active';
  end if;

  if (
    select count(*)
    from public.audit_usage
    where user_id = new.user_id
      and kind = 'audit_created'
      and created_at > now() - interval '24 hours'
  ) > 20 then
    raise exception 'audit_limit_daily';
  end if;

  return null;
end;
$$;

-- AFTER triggers fire in name order. The "zz" prefix makes this one run after
-- the job and the usage row exist, which also covers multi-row inserts.
create trigger audits_zz_enforce_limits
  after insert on public.audits
  for each row execute function public.enforce_audit_limits();

revoke execute on function
  public.guard_audit_columns(),
  public.enforce_audit_limits()
from public, anon, authenticated;
