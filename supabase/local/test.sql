-- Access-rule tests for schema.sql. Runs inside a transaction and rolls back, so the database stays clean.
-- Each line prints OK or BLOCKED; lines marked [expect ...] say what should happen.
\set QUIET on
\pset tuples_only on
\pset format unaligned
begin;

create function pg_temp.t(label text, stmt text) returns text language plpgsql as $$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return label || ': OK (' || n || ' rows)';
exception when others then
  return label || ': BLOCKED (' || sqlerrm || ')';
end $$;

set local role authenticated;

-- ---------------------------------------------------------- Asha creates a trip
set local request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000000';
select pg_temp.t('A creates group', $q$insert into groups (id,name,type) values ('g1','Goa','trip')$q$);
select pg_temp.t('A adds self + Bob + Cara', $q$insert into group_members (id,group_id,name,user_id) values ('m1','g1','Asha',auth.uid()),('m2','g1','Bob',null),('m3','g1','Cara',null)$q$);
select pg_temp.t('A links Bob''s account [expect BLOCKED]', $q$insert into group_members (id,group_id,name,user_id) values ('mx','g1','X','bbbbbbbb-0000-0000-0000-000000000000')$q$);
select pg_temp.t('A adds expense', $q$insert into expenses (id,group_id,title,amount,paid_by,split,date) values ('e1','g1','Hotel',9000,'m1','{"mode":"equal","values":{"m1":1,"m2":1}}','2026-11-01')$q$);
select pg_temp.t('A changes invite code [expect BLOCKED]', $q$update groups set invite_code='HACKED' where id='g1'$q$);
select pg_temp.t('A renames group', $q$update groups set name='Goa 2026' where id='g1'$q$);
select invite_code as code from groups where id = 'g1' \gset

-- ---------------------------------------------------------- Bob joins with the code
set local request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000000';
select 'B sees groups before joining [expect 0]: ' || count(*) from groups;
select 'B sees expenses before joining [expect 0]: ' || count(*) from expenses;
select pg_temp.t('B adds expense before joining [expect BLOCKED]', $q$insert into expenses (id,group_id,title,amount,paid_by,split,date) values ('e2','g1','x',1,'m2','{}','2026-11-01')$q$);
select 'B invite preview: ' || group_invite_preview(lower(:'code'))::text;
select pg_temp.t('B joins as Bob', format($q$select join_group(%L, 'm2')$q$, :'code'));
select 'B sees groups after joining [expect 1]: ' || count(*) from groups;
select pg_temp.t('B adds expense', $q$insert into expenses (id,group_id,title,amount,paid_by,split,date) values ('e2','g1','Cab',3000,'m2','{"mode":"equal","values":{"m1":1,"m2":1}}','2026-11-02')$q$);
select pg_temp.t('B renames Cara', $q$update group_members set name='Cara K' where id='m3'$q$);
select pg_temp.t('B adds Cara''s phone', $q$update group_members set phone='+919876543210' where id='m3'$q$);
select pg_temp.t('B sets a junk phone [expect BLOCKED]', $q$update group_members set phone='call me' where id='m3'$q$);
select pg_temp.t('B links Cara to another account [expect BLOCKED]', $q$update group_members set user_id='cccccccc-0000-0000-0000-000000000000' where id='m3'$q$);
select pg_temp.t('B removes Asha (joined) [expect 0 rows]', $q$delete from group_members where id='m1'$q$);
select pg_temp.t('B deletes the group [expect 0 rows]', $q$delete from groups where id='g1'$q$);

-- ---------------------------------------------------------- Cara
set local request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000000';
select pg_temp.t('C claims Bob (already taken) [expect BLOCKED]', format($q$select join_group(%L, 'm2')$q$, :'code'));
select pg_temp.t('C joins as a new member', format($q$select join_group(%L, null, 'Chris')$q$, :'code'));
select pg_temp.t('C uses a wrong code [expect BLOCKED]', $q$select join_group('ZZZZZZ')$q$);
select pg_temp.t('C creates apartment group g2', $q$insert into groups (id,name,type,maintenance_amount) values ('g2','Green Park','apartment',250000)$q$);
select pg_temp.t('C adds self to g2', $q$insert into group_members (id,group_id,name,user_id) values ('c1','g2','A-101 Cara',auth.uid())$q$);
select pg_temp.t('C: g1 expense paid by a g2 member [expect BLOCKED]', $q$insert into expenses (id,group_id,title,amount,paid_by,split,date) values ('e3','g1','x',100,'c1','{}','2026-11-01')$q$);
select pg_temp.t('C marks maintenance paid', $q$insert into maintenance_payments values ('g2','2026-11','c1','2026-11-05')$q$);
select pg_temp.t('C uses month 13 [expect BLOCKED]', $q$insert into maintenance_payments values ('g2','2026-13','c1','2026-11-05')$q$);
select pg_temp.t('C leaves own group [expect BLOCKED]', $q$select leave_group('g2')$q$);
select pg_temp.t('C records payment to self [expect BLOCKED]', $q$insert into payments (id,group_id,from_member,to_member,amount,date) values ('p0','g2','c1','c1',100,'2026-11-05')$q$);

-- ---------------------------------------------------------- Bob leaves, Asha deletes
set local request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000000';
select pg_temp.t('B leaves g1', $q$select leave_group('g1')$q$);
select 'B sees groups after leaving [expect 0]: ' || count(*) from groups;

set local request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000000';
select 'A sees g1 members: ' || string_agg(name || case when user_id is null then '' else '*' end, ', ' order by created_at, id) from group_members;
select 'A sees Cara''s group g2 [expect 0]: ' || count(*) from groups where id = 'g2';
select pg_temp.t('A deletes g1 (removes its members & expenses too)', $q$delete from groups where id='g1'$q$);

reset role;
select 'Left in g1 after delete [expect 0/0]: members=' || (select count(*) from group_members where group_id='g1')
       || ' expenses=' || (select count(*) from expenses where group_id='g1');
set local role anon;
select pg_temp.t('Signed-out visitor reads groups [expect BLOCKED]', $q$select * from groups$q$);
select pg_temp.t('Signed-out visitor calls join_group [expect BLOCKED]', format($q$select join_group(%L)$q$, :'code'));
reset role;

rollback;
