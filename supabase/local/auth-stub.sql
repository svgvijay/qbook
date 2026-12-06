-- Minimal stand-in for what Supabase provides, so schema.sql runs on plain PostgreSQL.
-- FOR LOCAL TESTING ONLY. Do not run this on Supabase.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id    uuid primary key,
  email text unique
);

-- Supabase reads the signed-in user from the request JWT; locally we read a session setting:
--   set request.jwt.claim.sub = '<user uuid>';
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

do $$ begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase grants table access to these roles by default; RLS policies then decide what is visible.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- Three local test users.
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'asha@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'bob@example.com'),
  ('cccccccc-0000-0000-0000-000000000000', 'cara@example.com')
on conflict do nothing;
