-- PD ХАБЭА апп — Supabase өгөгдлийн сан
-- «Шинэ ажилтны систем»-ийн Supabase төсөлд нэмнэ: нэг данс, нэг нууц үгээр хоёр апп руу нэвтэрнэ.
-- Supabase → SQL Editor → New query → энэ бүх текстийг буулгаад Run дарна.
-- Дахин ажиллуулж болно: хүснэгт, өгөгдөл устахгүй.

-- ---------------------------------------------------------------- хүснэгтүүд
-- Аппыг ашиглах хүмүүс, эрх: pending (хүлээгдэж буй), viewer (зөвхөн харах), member (ажилтан), admin
create table if not exists public.habea_members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  name       text not null default '',
  email      text not null default '',
  role       text not null default 'pending' check (role in ('pending', 'viewer', 'member', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Аппын бүх бүртгэл: «цуглуулга/дугаар» замтай JSON баримт (үзлэг, аюул, зааварчилгаа, торгууль ...)
create table if not exists public.habea_docs (
  path       text primary key,
  coll       text not null,
  data       jsonb not null default '{}'::jsonb,
  deleted    boolean not null default false,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists habea_docs_sync_idx on public.habea_docs (updated_at, path);

alter table public.habea_members enable row level security;
alter table public.habea_docs enable row level security;

-- ---------------------------------------------------------------- эрх
-- «Шинэ ажилтны систем»-ийн админ энэ аппад ч админ байна.
create or replace function public.habea_role() returns text
language plpgsql stable security definer set search_path = public as $$
declare
  r text;
  a boolean := false;
begin
  if auth.uid() is null then return 'none'; end if;
  if to_regclass('public.profiles') is not null then
    execute 'select exists (select 1 from public.profiles where id = $1 and role = ''admin'')' into a using auth.uid();
    if a then return 'admin'; end if;
  end if;
  select m.role into r from public.habea_members m where m.user_id = auth.uid();
  return coalesce(r, 'pending');
end $$;

create or replace function public.habea_app_coll(c text) returns boolean
language sql immutable as $$
  select c = any (array['config', 'hazards', 'hz_mgmt', 'inspections', 'templates', 'permits', 'pt_mgmt',
                        'toolbox', 'alerts', 'docs', 'trainings', 'acks', 'subs', 'briefs', 'docacks',
                        'mats', 'mat_mgmt', 'fines'])
$$;

-- Эдгээрийг зөвхөн админ (ХАБЭА-ын ажилтан, удирдлага) өөрчилнө
create or replace function public.habea_admin_coll(c text) returns boolean
language sql immutable as $$
  select c = any (array['config', 'hz_mgmt', 'templates', 'pt_mgmt', 'alerts', 'docs', 'trainings',
                        'subs', 'mat_mgmt', 'fines'])
$$;

drop policy if exists habea_members_read on public.habea_members;
create policy habea_members_read on public.habea_members for select to authenticated
  using (user_id = auth.uid() or (select public.habea_role()) in ('viewer', 'member', 'admin'));

drop policy if exists habea_docs_read on public.habea_docs;
create policy habea_docs_read on public.habea_docs for select to authenticated
  using ((select public.habea_role()) in ('viewer', 'member', 'admin'));

-- ---------------------------------------------------------------- хэрэглэгчийн үйлдэл
-- Аппад анх ороход бүртгэнэ; эрхийг буцаана
create or replace function public.habea_join(p_name text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid     uuid := auth.uid();
  v_email text;
  v_name  text;
  m       public.habea_members;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select u.email, coalesce(u.raw_user_meta_data ->> 'full_name', '') into v_email, v_name
  from auth.users u where u.id = uid;
  v_name := coalesce(nullif(left(trim(coalesce(p_name, '')), 80), ''), nullif(left(trim(v_name), 80), ''),
                     split_part(coalesce(v_email, ''), '@', 1));
  insert into public.habea_members (user_id, name, email) values (uid, v_name, coalesce(v_email, ''))
  on conflict (user_id) do update set email = excluded.email
    where public.habea_members.email is distinct from excluded.email;
  select * into m from public.habea_members where user_id = uid;
  return jsonb_build_object('role', public.habea_role(), 'name', m.name, 'email', m.email);
end $$;

-- Хэрэглэгчдийн жагсаалт (нэр, эрх); «Шинэ ажилтны систем»-ийн админыг тэмдэглэнэ
create or replace function public.habea_list()
returns table (user_id uuid, name text, email text, role text, sys_admin boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.habea_role() not in ('viewer', 'member', 'admin') then raise exception 'forbidden'; end if;
  if to_regclass('public.profiles') is not null then
    return query execute
      'select m.user_id, m.name, m.email, m.role,
              exists (select 1 from public.profiles p where p.id = m.user_id and p.role = ''admin''),
              m.created_at
       from public.habea_members m order by m.created_at';
  else
    return query select m.user_id, m.name, m.email, m.role, false, m.created_at
                 from public.habea_members m order by m.created_at;
  end if;
end $$;

create or replace function public.habea_rename(p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'bad_name'; end if;
  update public.habea_members set name = left(trim(p_name), 80), updated_at = now() where user_id = auth.uid();
end $$;

create or replace function public.habea_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.habea_role() <> 'admin' then raise exception 'forbidden'; end if;
  if p_role not in ('pending', 'viewer', 'member', 'admin') then raise exception 'bad_role'; end if;
  if p_user = auth.uid() then raise exception 'self_role'; end if;
  update public.habea_members set role = p_role, updated_at = now() where user_id = p_user;
  if not found then raise exception 'not_found'; end if;
end $$;

-- ---------------------------------------------------------------- бүртгэл бичих
create or replace function public.habea_merge(a jsonb, b jsonb) returns jsonb
language plpgsql immutable as $$
declare
  r jsonb := coalesce(a, '{}'::jsonb);
  k text;
  v jsonb;
begin
  if jsonb_typeof(r) <> 'object' then r := '{}'::jsonb; end if;
  for k, v in select * from jsonb_each(coalesce(b, '{}'::jsonb)) loop
    if jsonb_typeof(v) = 'object' and jsonb_typeof(r -> k) = 'object' then
      r := jsonb_set(r, array[k], public.habea_merge(r -> k, v));
    else
      r := jsonb_set(r, array[k], v, true);
    end if;
  end loop;
  return r;
end $$;

create or replace function public.habea_set_path(d jsonb, keys text[], v jsonb) returns jsonb
language plpgsql immutable as $$
declare
  cur jsonb;
begin
  d := coalesce(d, '{}'::jsonb);
  if jsonb_typeof(d) <> 'object' then d := '{}'::jsonb; end if;
  if coalesce(array_length(keys, 1), 0) = 1 then
    return jsonb_set(d, array[keys[1]], v, true);
  end if;
  cur := d -> keys[1];
  if cur is null or jsonb_typeof(cur) <> 'object' then cur := '{}'::jsonb; end if;
  return jsonb_set(d, array[keys[1]], public.habea_set_path(cur, keys[2:], v), true);
end $$;

-- Апп өөрчлөлтүүдийг багцаар илгээнэ: [{t:'set'|'update'|'delete', path, data, merge}]
create or replace function public.habea_write(p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  r    text := public.habea_role();
  op   jsonb;
  t    text;
  p    text;
  c    text;
  id   text;
  d    jsonb;
  k    text;
  v    jsonb;
  cur  public.habea_docs;
  live boolean;
  res  jsonb := '[]'::jsonb;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if r not in ('member', 'admin') then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 500 then raise exception 'bad_ops'; end if;

  for op in select * from jsonb_array_elements(p_ops) loop
    t := op ->> 't';
    p := op ->> 'path';
    if p is null or p !~ '^[A-Za-z0-9_-]{1,64}/[A-Za-z0-9_-]{1,128}$' then raise exception 'bad_path'; end if;
    c := split_part(p, '/', 1);
    id := split_part(p, '/', 2);
    if not public.habea_app_coll(c) then raise exception 'bad_collection'; end if;
    if c = 'acks' then
      if id <> uid::text then raise exception 'forbidden'; end if;
    elsif t = 'delete' then
      if r <> 'admin' then raise exception 'forbidden'; end if;
    elsif public.habea_admin_coll(c) and r <> 'admin' then
      raise exception 'forbidden';
    end if;

    select * into cur from public.habea_docs h where h.path = p for update;
    live := found and not cur.deleted;

    if t = 'delete' then
      if found then
        update public.habea_docs set data = '{}'::jsonb, deleted = true, updated_by = uid, updated_at = clock_timestamp()
        where path = p returning * into cur;
      else
        continue;
      end if;
    elsif t in ('set', 'update') then
      d := op -> 'data';
      if d is null or jsonb_typeof(d) <> 'object' then raise exception 'bad_data'; end if;
      if t = 'update' then
        if not live then
          -- Баримт устсан бол өөрчлөлтийг алгасаж, одоогийн байдлыг буцаана
          if found then
            res := res || jsonb_build_array(jsonb_build_object('path', cur.path, 'data', cur.data, 'deleted', cur.deleted, 'updated_at', cur.updated_at));
          else
            res := res || jsonb_build_array(jsonb_build_object('path', p, 'data', '{}'::jsonb, 'deleted', true, 'updated_at', clock_timestamp()));
          end if;
          continue;
        end if;
        v := cur.data;
        for k in select jsonb_object_keys(d) loop
          v := public.habea_set_path(v, string_to_array(k, '.'), d -> k);
        end loop;
        d := v;
      elsif coalesce((op ->> 'merge')::boolean, false) and live then
        d := public.habea_merge(cur.data, d);
      end if;
      -- Ажилтан шинэ бүртгэлийг зөвхөн өөрийн нэрээр үүсгэнэ
      if not live and r <> 'admin' and c <> 'acks' and d ? 'by' and (d ->> 'by') is distinct from uid::text then
        raise exception 'forbidden_author';
      end if;
      if octet_length(d::text) > 1500000 then raise exception 'too_large'; end if;
      insert into public.habea_docs as h (path, coll, data, deleted, created_by, updated_by, created_at, updated_at)
      values (p, c, d, false, uid, uid, now(), clock_timestamp())
      on conflict (path) do update set
        data = excluded.data,
        deleted = false,
        updated_by = uid,
        updated_at = clock_timestamp(),
        created_by = case when h.deleted then uid else h.created_by end
      returning * into cur;
    else
      raise exception 'bad_op';
    end if;
    res := res || jsonb_build_array(jsonb_build_object('path', cur.path, 'data', cur.data, 'deleted', cur.deleted, 'updated_at', cur.updated_at));
  end loop;
  return res;
end $$;

revoke all on function public.habea_join(text) from public, anon;
revoke all on function public.habea_rename(text) from public, anon;
revoke all on function public.habea_set_role(uuid, text) from public, anon;
revoke all on function public.habea_write(jsonb) from public, anon;
revoke all on function public.habea_list() from public, anon;
grant execute on function public.habea_join(text) to authenticated;
grant execute on function public.habea_rename(text) to authenticated;
grant execute on function public.habea_set_role(uuid, text) to authenticated;
grant execute on function public.habea_write(jsonb) to authenticated;
grant execute on function public.habea_list() to authenticated;
grant execute on function public.habea_role() to authenticated;
grant select on public.habea_docs to authenticated;
grant select on public.habea_members to authenticated;

-- ---------------------------------------------------------------- зураг (Storage)
insert into storage.buckets (id, name, public) values ('habea', 'habea', true)
on conflict (id) do nothing;

drop policy if exists habea_upload on storage.objects;
create policy habea_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'habea' and (select public.habea_role()) in ('member', 'admin'));

drop policy if exists habea_view on storage.objects;
create policy habea_view on storage.objects for select to authenticated
  using (bucket_id = 'habea' and (select public.habea_role()) in ('viewer', 'member', 'admin'));

drop policy if exists habea_remove on storage.objects;
create policy habea_remove on storage.objects for delete to authenticated
  using (bucket_id = 'habea' and (select public.habea_role()) = 'admin');

-- ---------------------------------------------------------------- шууд шинэчлэл (Realtime)
do $$
begin
  begin
    alter publication supabase_realtime add table public.habea_docs;
  exception when duplicate_object or undefined_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.habea_members;
  exception when duplicate_object or undefined_object then null;
  end;
end $$;

-- ---------------------------------------------------------------- админууд
-- Доорх имэйлээр бүртгэлтэй хүмүүс админ болно. Шинээр бүртгүүлсэн бол энэ SQL-ийг дахин ажиллуулна,
-- эсвэл одоо байгаа админ аппын «Хэрэглэгчид, эрх олгох» хэсгээс эрх олгоно.
insert into public.habea_members (user_id, name, email, role)
select u.id,
       coalesce(nullif(left(trim(u.raw_user_meta_data ->> 'full_name'), 80), ''), split_part(u.email, '@', 1)),
       u.email,
       'admin'
from auth.users u
where lower(u.email) in ('hse@pdsolutions.mn', 'erdenemunkh@pdsolutions.mn')
on conflict (user_id) do update set role = 'admin', updated_at = now();
