-- Minimal stand-in for the parts of Supabase the migrations depend on.
-- Test-only: never apply this to a real project.

create role anon;
create role authenticated;
create role service_role bypassrls;

create schema auth;

create table auth.users (
  id uuid primary key,
  raw_user_meta_data jsonb
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create schema storage;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

grant usage on schema public, auth to anon, authenticated, service_role;

-- Mimic Supabase's broad default grants, so the tests prove they are revoked.
alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;
