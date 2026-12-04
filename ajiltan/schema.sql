-- PD Solutions — Шинэ ажилтны систем: Supabase өгөгдлийн сан
-- Supabase → SQL Editor → New query → энэ бүх текстийг буулгаад Run дарна.
-- Дахин ажиллуулж болно: хүснэгт, өгөгдөл устахгүй.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- хүснэгтүүд
create table if not exists public.app_settings (
  key   text primary key,
  value text not null
);
insert into public.app_settings (key, value) values ('signup_code', 'PD2026')
on conflict (key) do nothing;

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  login       text,
  phone       text,
  email       text,
  unit        text,
  position    text,
  level       text check (level is null or level ~ '^L([1-9]|10)$'),
  manager_id  uuid references public.profiles (id) on delete set null,
  role        text not null default 'employee' check (role in ('employee', 'manager', 'hr', 'admin')),
  status      text not null default 'pending' check (status in ('pending', 'probation', 'extended', 'confirmed', 'left')),
  start_date  date,
  created_at  timestamptz not null default now()
);
create index if not exists profiles_manager_idx on public.profiles (manager_id);

create table if not exists public.checklist (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  item     text not null,
  done_at  timestamptz not null default now(),
  primary key (user_id, item)
);

create table if not exists public.reports (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('week1', 'month1')),
  answers      jsonb not null default '{}'::jsonb,
  self_scores  jsonb,
  status       text not null default 'draft' check (status in ('draft', 'submitted', 'reviewed')),
  submitted_at timestamptz,
  review       jsonb,
  reviewed_by  uuid references public.profiles (id) on delete set null,
  reviewed_at  timestamptz,
  updated_at   timestamptz not null default now(),
  unique (user_id, kind)
);

create table if not exists public.assessments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  period      text not null,
  scores      jsonb not null,
  kpi         numeric not null check (kpi >= 0 and kpi <= 150),
  years       numeric not null check (years >= 0),
  total       numeric not null,
  note        text,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists assessments_user_idx on public.assessments (user_id);

-- ---------------------------------------------------------------- туслах функц (RLS-ийн давталтаас сэргийлж security definer)
create or replace function public.is_hr() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('hr', 'admin') from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.my_manager_id() returns uuid
language sql stable security definer set search_path = public as $$
  select manager_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_manager_of(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p_user and manager_id = auth.uid())
$$;

-- ---------------------------------------------------------------- шинэ хэрэглэгч бүртгэгдэхэд
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta      jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_code    text;
  v_first   boolean;
  v_email   text;
  v_start   date;
begin
  select value into v_code from public.app_settings where key = 'signup_code';
  if v_code is not null and v_code <> '' and coalesce(meta ->> 'code', '') <> v_code then
    raise exception 'signup_code_invalid';
  end if;

  select not exists (select 1 from public.profiles where role = 'admin') into v_first;
  v_email := case when new.email like 'utas%@pdsolutions.mn' then null else new.email end;
  begin
    v_start := nullif(meta ->> 'start_date', '')::date;
  exception when others then
    v_start := null;
  end;

  insert into public.profiles (id, full_name, login, phone, email, unit, position, start_date, role, status)
  values (
    new.id,
    left(coalesce(meta ->> 'full_name', ''), 120),
    left(meta ->> 'login', 120),
    left(meta ->> 'phone', 30),
    v_email,
    left(meta ->> 'unit', 40),
    left(meta ->> 'position', 120),
    coalesce(v_start, current_date),
    case when v_first then 'admin' else 'employee' end,
    case when v_first then 'confirmed' else 'pending' end
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- SQL-ээс өмнө бүртгүүлсэн, профайлгүй хэрэглэгчдэд профайл үүсгэнэ; хамгийн эхний нь админ болно
insert into public.profiles (id, full_name, login, phone, email, unit, position, start_date, role, status)
select u.id,
       left(coalesce(u.raw_user_meta_data ->> 'full_name', ''), 120),
       left(u.raw_user_meta_data ->> 'login', 120),
       left(u.raw_user_meta_data ->> 'phone', 30),
       case when u.email like 'utas%@pdsolutions.mn' then null else u.email end,
       left(u.raw_user_meta_data ->> 'unit', 40),
       left(u.raw_user_meta_data ->> 'position', 120),
       case when (u.raw_user_meta_data ->> 'start_date') ~ '^\d{4}-\d{2}-\d{2}$' then (u.raw_user_meta_data ->> 'start_date')::date else current_date end,
       'employee', 'pending'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);
update public.profiles set role = 'admin', status = 'confirmed'
where not exists (select 1 from public.profiles where role = 'admin')
  and id = (select u.id from auth.users u join public.profiles p on p.id = u.id order by u.created_at limit 1);

-- ---------------------------------------------------------------- ажилтны үйлдэл
create or replace function public.update_my_profile(p_patch jsonb) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare r public.profiles;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  update public.profiles set
    full_name = coalesce(left(p_patch ->> 'full_name', 120), full_name),
    phone     = coalesce(left(p_patch ->> 'phone', 30), phone),
    position  = coalesce(left(p_patch ->> 'position', 120), position)
  where id = auth.uid()
  returning * into r;
  return r;
end $$;

create or replace function public.save_my_report(p_kind text, p_answers jsonb, p_self jsonb, p_submit boolean)
returns public.reports
language plpgsql security definer set search_path = public as $$
declare r public.reports;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_kind not in ('week1', 'month1') then raise exception 'bad_kind'; end if;
  select * into r from public.reports where user_id = auth.uid() and kind = p_kind;
  if found and r.status = 'reviewed' then raise exception 'already_reviewed'; end if;
  insert into public.reports as rp (user_id, kind, answers, self_scores, status, submitted_at, updated_at)
  values (auth.uid(), p_kind, coalesce(p_answers, '{}'::jsonb), p_self,
          case when p_submit then 'submitted' else 'draft' end,
          case when p_submit then now() end, now())
  on conflict (user_id, kind) do update set
    answers      = excluded.answers,
    self_scores  = excluded.self_scores,
    status       = case when p_submit then 'submitted' else rp.status end,
    submitted_at = case when p_submit then now() else rp.submitted_at end,
    updated_at   = now()
  returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------- удирдлага, Хүний нөөцийн үйлдэл
create or replace function public.review_report(p_id uuid, p_review jsonb) returns public.reports
language plpgsql security definer set search_path = public as $$
declare r public.reports;
begin
  select * into r from public.reports where id = p_id;
  if not found then raise exception 'not_found'; end if;
  if not (public.is_hr() or public.is_manager_of(r.user_id)) then raise exception 'forbidden'; end if;
  if r.status = 'draft' then raise exception 'not_submitted'; end if;
  update public.reports set
    review = p_review, status = 'reviewed', reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = p_id
  returning * into r;
  return r;
end $$;

create or replace function public.add_assessment(p_user uuid, p_period text, p_scores jsonb, p_kpi numeric, p_years numeric, p_note text)
returns public.assessments
language plpgsql security definer set search_path = public as $$
declare
  r public.assessments;
  v_points numeric;
  v_skill  numeric;
  v_exp    numeric;
  v_total  numeric;
begin
  if not (public.is_hr() or public.is_manager_of(p_user)) then raise exception 'forbidden'; end if;
  select coalesce(sum(least(greatest(value::numeric, 1), 5)), 0) into v_points
  from jsonb_each_text(coalesce(p_scores, '{}'::jsonb));
  v_skill := least(greatest(30 + 2 * v_points, 0), 100);
  v_exp := case when p_years < 1 then 20 when p_years < 2 then 50 when p_years < 3 then 70 when p_years < 5 then 85 else 100 end;
  v_total := round(0.4 * v_skill + 0.4 * least(p_kpi, 100) + 0.2 * v_exp, 1);
  insert into public.assessments (user_id, period, scores, kpi, years, total, note, created_by)
  values (p_user, left(p_period, 20), p_scores, p_kpi, p_years, v_total, left(p_note, 2000), auth.uid())
  returning * into r;
  return r;
end $$;

create or replace function public.admin_update_profile(p_id uuid, p_patch jsonb) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  r public.profiles;
  v_manager uuid;
begin
  if not public.is_hr() then raise exception 'forbidden'; end if;
  if not public.is_admin() and (
       (p_patch ? 'role' and (p_patch ->> 'role') = 'admin')
       or exists (select 1 from public.profiles where id = p_id and role = 'admin')) then
    raise exception 'forbidden';
  end if;
  if p_patch ? 'manager_id' then
    v_manager := nullif(p_patch ->> 'manager_id', '')::uuid;
    if v_manager = p_id then raise exception 'self_manager'; end if;
  end if;
  update public.profiles set
    full_name  = coalesce(left(p_patch ->> 'full_name', 120), full_name),
    phone      = coalesce(left(p_patch ->> 'phone', 30), phone),
    unit       = coalesce(left(p_patch ->> 'unit', 40), unit),
    position   = coalesce(left(p_patch ->> 'position', 120), position),
    level      = case when p_patch ? 'level' then nullif(p_patch ->> 'level', '') else level end,
    manager_id = case when p_patch ? 'manager_id' then v_manager else manager_id end,
    role       = coalesce(p_patch ->> 'role', role),
    status     = coalesce(p_patch ->> 'status', status),
    start_date = case when p_patch ? 'start_date' then nullif(p_patch ->> 'start_date', '')::date else start_date end
  where id = p_id
  returning * into r;
  if v_manager is not null then
    update public.profiles set role = 'manager' where id = v_manager and role = 'employee';
  end if;
  return r;
end $$;

create or replace function public.admin_set_password(p_id uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_hr() then raise exception 'forbidden'; end if;
  if not public.is_admin() and exists (select 1 from public.profiles where id = p_id and role = 'admin') then
    raise exception 'forbidden';
  end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'weak_password'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
  where id = p_id;
end $$;

create or replace function public.get_signup_code() returns text
language sql stable security definer set search_path = public as $$
  select case when public.is_hr() then (select value from public.app_settings where key = 'signup_code') end
$$;

create or replace function public.set_signup_code(p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.app_settings (key, value) values ('signup_code', coalesce(p_code, ''))
  on conflict (key) do update set value = excluded.value;
end $$;

-- ---------------------------------------------------------------- эрхийн хамгаалалт (RLS)
alter table public.app_settings enable row level security;
alter table public.profiles     enable row level security;
alter table public.checklist    enable row level security;
alter table public.reports      enable row level security;
alter table public.assessments  enable row level security;

revoke all on public.app_settings, public.profiles, public.checklist, public.reports, public.assessments from anon, authenticated;
grant select on public.profiles, public.reports, public.assessments to authenticated;
grant select, insert, delete on public.checklist to authenticated;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or manager_id = auth.uid() or id = public.my_manager_id() or public.is_hr());

drop policy if exists checklist_read on public.checklist;
create policy checklist_read on public.checklist for select to authenticated
  using (user_id = auth.uid() or public.is_manager_of(user_id) or public.is_hr());
drop policy if exists checklist_insert on public.checklist;
create policy checklist_insert on public.checklist for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists checklist_delete on public.checklist;
create policy checklist_delete on public.checklist for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports for select to authenticated
  using (user_id = auth.uid() or public.is_manager_of(user_id) or public.is_hr());

drop policy if exists assessments_read on public.assessments;
create policy assessments_read on public.assessments for select to authenticated
  using (user_id = auth.uid() or public.is_manager_of(user_id) or public.is_hr());

revoke all on function public.is_hr(), public.is_admin(), public.my_manager_id(), public.is_manager_of(uuid),
  public.update_my_profile(jsonb), public.save_my_report(text, jsonb, jsonb, boolean),
  public.review_report(uuid, jsonb), public.add_assessment(uuid, text, jsonb, numeric, numeric, text),
  public.admin_update_profile(uuid, jsonb), public.admin_set_password(uuid, text),
  public.get_signup_code(), public.set_signup_code(text) from public, anon;
grant execute on function public.is_hr(), public.is_admin(), public.my_manager_id(), public.is_manager_of(uuid),
  public.update_my_profile(jsonb), public.save_my_report(text, jsonb, jsonb, boolean),
  public.review_report(uuid, jsonb), public.add_assessment(uuid, text, jsonb, numeric, numeric, text),
  public.admin_update_profile(uuid, jsonb), public.admin_set_password(uuid, text),
  public.get_signup_code(), public.set_signup_code(text) to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
