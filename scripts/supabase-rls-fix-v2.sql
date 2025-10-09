-- Supabase RLS fix v2: robust removal of existing policies, private security schema, is_admin function (SECURITY DEFINER), and policies for public.profiles and public.students
-- Idempotent where possible

-- 1) Private schema and SECURITY DEFINER function
create schema if not exists security;

create or replace function security.is_admin(uid uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists(
    select 1
    from public.profiles p
    where p.id = uid
      and p.role = 'admin'
  );
$$;

grant usage on schema security to authenticated;
grant execute on function security.is_admin(uuid) to authenticated;

-- 2) Ensure RLS enabled
alter table public.profiles enable row level security;
alter table public.students enable row level security;

-- 3) Robustly drop ALL existing policies on the two tables to avoid recursion/conflicts
-- Drop for profiles
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', r.policyname);
  END LOOP;
END $$;

-- Drop for students
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.students', r.policyname);
  END LOOP;
END $$;

-- 4) New policies (non-recursive), explicitly using security.is_admin
-- PROFILES
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

create policy "profiles_select_admin"
  on public.profiles for select
  to authenticated
  using (security.is_admin(auth.uid()));

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using (security.is_admin(auth.uid()))
  with check (security.is_admin(auth.uid()));

create policy "profiles_delete_admin"
  on public.profiles for delete
  to authenticated
  using (security.is_admin(auth.uid()));

-- STUDENTS
create policy "students_select_own"
  on public.students for select
  to authenticated
  using (auth.uid() = id);

create policy "students_select_admin"
  on public.students for select
  to authenticated
  using (security.is_admin(auth.uid()));

create policy "students_insert_admin"
  on public.students for insert
  to authenticated
  with check (security.is_admin(auth.uid()));

create policy "students_update_admin"
  on public.students for update
  to authenticated
  using (security.is_admin(auth.uid()))
  with check (security.is_admin(auth.uid()));

create policy "students_delete_admin"
  on public.students for delete
  to authenticated
  using (security.is_admin(auth.uid()));