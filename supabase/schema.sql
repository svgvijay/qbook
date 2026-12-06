-- QBook database schema for Supabase.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: it drops and recreates the QBook objects (this deletes QBook data).

drop table if exists public.maintenance_payments, public.payments, public.expenses, public.group_members, public.groups cascade;
drop function if exists public.is_group_member(text);
drop function if exists public.group_invite_preview(text);
drop function if exists public.join_group(text, text, text);
drop function if exists public.leave_group(text);

-- ---------------------------------------------------------------- tables

create table public.groups (
  id                 text primary key default gen_random_uuid()::text,
  name               text not null check (char_length(name) between 1 and 100),
  type               text not null check (type in ('trip', 'bills', 'apartment', 'other')),
  currency           text not null default 'INR',
  maintenance_amount bigint check (maintenance_amount > 0),
  invite_code        text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_by         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at         timestamptz not null default now()
);

-- A member is a person (or flat) in a group. user_id is null until that person joins with the invite code.
create table public.group_members (
  id         text primary key,
  group_id   text not null references public.groups (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 100),
  phone      text check (phone ~ '^\+?[0-9]{6,15}$'),
  user_id    uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, id),
  unique (group_id, user_id)
);

-- Amounts are integers in minor units (paise / cents).
create table public.expenses (
  id         text primary key,
  group_id   text not null references public.groups (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  amount     bigint not null check (amount > 0),
  paid_by    text not null,
  split      jsonb not null,
  category   text not null default 'other',
  date       date not null,
  note       text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (group_id, paid_by) references public.group_members (group_id, id)
);

create table public.payments (
  id          text primary key,
  group_id    text not null references public.groups (id) on delete cascade,
  from_member text not null,
  to_member   text not null,
  amount      bigint not null check (amount > 0),
  date        date not null,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  check (from_member <> to_member),
  foreign key (group_id, from_member) references public.group_members (group_id, id),
  foreign key (group_id, to_member) references public.group_members (group_id, id)
);

create table public.maintenance_payments (
  group_id  text not null references public.groups (id) on delete cascade,
  month     text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  member_id text not null,
  paid_on   date not null,
  primary key (group_id, month, member_id),
  foreign key (group_id, member_id) references public.group_members (group_id, id) on delete cascade
);

create index on public.group_members (user_id);
create index on public.expenses (group_id);
create index on public.payments (group_id);

-- ---------------------------------------------------------------- access helper

-- True when the signed-in user created the group or has joined it.
-- security definer so policies can call it without recursing into RLS.
create function public.is_group_member(gid text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid())
      or exists (select 1 from groups where id = gid and created_by = auth.uid());
$$;

-- ---------------------------------------------------------------- row level security

alter table public.groups               enable row level security;
alter table public.group_members        enable row level security;
alter table public.expenses             enable row level security;
alter table public.payments             enable row level security;
alter table public.maintenance_payments enable row level security;

create policy groups_select on public.groups for select to authenticated
  using (created_by = auth.uid() or public.is_group_member(id));
create policy groups_insert on public.groups for insert to authenticated
  with check (created_by = auth.uid());
create policy groups_update on public.groups for update to authenticated
  using (public.is_group_member(id)) with check (public.is_group_member(id));
create policy groups_delete on public.groups for delete to authenticated
  using (created_by = auth.uid());

create policy members_select on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
-- You may only link a new member row to yourself; others are added as unlinked names.
create policy members_insert on public.group_members for insert to authenticated
  with check (public.is_group_member(group_id) and (user_id is null or user_id = auth.uid()));
create policy members_update on public.group_members for update to authenticated
  using (public.is_group_member(group_id));
-- People who have joined can't be removed by others (they can leave themselves).
create policy members_delete on public.group_members for delete to authenticated
  using (public.is_group_member(group_id) and user_id is null);

create policy expenses_all on public.expenses for all to authenticated
  using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));
create policy payments_all on public.payments for all to authenticated
  using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));
create policy maintenance_all on public.maintenance_payments for all to authenticated
  using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));

-- Table access for signed-in users (RLS above still limits which rows they reach).
-- Granted explicitly: newer Supabase projects no longer grant this by default.
grant usage on schema public to authenticated;
grant select, insert, delete on public.groups, public.group_members to authenticated;
grant select, insert, update, delete on public.expenses, public.payments, public.maintenance_payments to authenticated;

-- Only the name and phone of a member can be edited directly; linking happens through join_group().
revoke update on public.group_members from authenticated, anon;
grant update (name, phone) on public.group_members to authenticated;
-- Invite codes and owners are fixed.
revoke update on public.groups from authenticated, anon;
grant update (name, type, currency, maintenance_amount) on public.groups to authenticated;

-- ---------------------------------------------------------------- invite / join

-- Look up a group by invite code: its name and the members nobody has claimed yet.
create function public.group_invite_preview(code text)
returns json language plpgsql stable security definer set search_path = public as $$
declare g groups;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into g from groups where invite_code = upper(trim(code));
  if not found then return null; end if;
  return json_build_object(
    'id', g.id, 'name', g.name, 'type', g.type,
    'already_member', public.is_group_member(g.id),
    'members', coalesce((
      select json_agg(json_build_object('id', m.id, 'name', m.name) order by m.created_at)
      from group_members m where m.group_id = g.id and m.user_id is null), '[]'::json));
end $$;

-- Join a group: claim an existing unlinked member (member_id) or add yourself as a new member.
create function public.join_group(code text, member_id text default null, display_name text default null)
returns text language plpgsql security definer set search_path = public as $$
declare g groups;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into g from groups where invite_code = upper(trim(code));
  if not found then raise exception 'Invalid invite code'; end if;
  if exists (select 1 from group_members where group_id = g.id and user_id = auth.uid()) then
    return g.id;
  end if;
  if member_id is not null then
    update group_members set user_id = auth.uid()
      where id = join_group.member_id and group_id = g.id and user_id is null;
    if not found then raise exception 'That person has already joined'; end if;
  else
    insert into group_members (id, group_id, name, user_id)
      values (gen_random_uuid()::text, g.id, coalesce(nullif(trim(display_name), ''), 'Member'), auth.uid());
  end if;
  return g.id;
end $$;

-- Leave a group: your member row stays (history is kept) but is no longer linked to you.
create function public.leave_group(gid text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from groups where id = gid and created_by = auth.uid()) then
    raise exception 'You created this group — delete it instead of leaving';
  end if;
  update group_members set user_id = null where group_id = gid and user_id = auth.uid();
end $$;

revoke execute on function public.group_invite_preview(text), public.join_group(text, text, text),
  public.leave_group(text), public.is_group_member(text) from public, anon;
grant execute on function public.group_invite_preview(text), public.join_group(text, text, text),
  public.leave_group(text), public.is_group_member(text) to authenticated;

-- ---------------------------------------------------------------- realtime

alter publication supabase_realtime add table
  public.groups, public.group_members, public.expenses, public.payments, public.maintenance_payments;
