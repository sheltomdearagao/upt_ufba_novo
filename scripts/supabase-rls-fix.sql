-- Supabase RLS fix: private security schema, is_admin function (SECURITY DEFINER), and policies for public.profiles and public.students
-- Safe to run multiple times (uses IF EXISTS on drops and idempotent grants)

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

-- Grants so policies can call the function
grant usage on schema security to authenticated;
grant execute on function security.is_admin(uuid) to authenticated;

-- 2) Ensure RLS enabled
alter table public.profiles enable row level security;
alter table public.students enable row level security;

-- 3) Clean up any existing policies that may cause recursion
-- Profiles
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_admin" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_update_admin" on public.profiles;
drop policy if exists "profiles_delete_admin" on public.profiles;

-- Students
drop policy if exists "students_select_own" on public.students;
drop policy if exists "students_select_admin" on public.students;
drop policy if exists "students_insert_admin" on public.students;
drop policy if exists "students_update_admin" on public.students;
drop policy if exists "students_delete_admin" on public.students;

-- 4) New policies (non-recursive), explicitly using security.is_admin
-- PROFILES
-- Select: owner can see their own profile
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

-- Select: admins can see all profiles
create policy "profiles_select_admin"
  on public.profiles for select
  to authenticated
  using (security.is_admin(auth.uid()));

-- Insert: users can create/upssert their own profile
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

-- Update: users can update their own profile
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Update: admins can update any profile (including role)
create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using (security.is_admin(auth.uid()))
  with check (security.is_admin(auth.uid()));

-- Delete: only admins can delete profiles (optional)
create policy "profiles_delete_admin"
  on public.profiles for delete
  to authenticated
  using (security.is_admin(auth.uid()));

-- STUDENTS
-- Select: student can see their own record
create policy "students_select_own"
  on public.students for select
  to authenticated
  using (auth.uid() = id);

-- Select: admins can see all students
create policy "students_select_admin"
  on public.students for select
  to authenticated
  using (security.is_admin(auth.uid()));

-- Insert: only admins can insert (app uses upsert)
create policy "students_insert_admin"
  on public.students for insert
  to authenticated
  with check (security.is_admin(auth.uid()));

-- Update: only admins can update
create policy "students_update_admin"
  on public.students for update
  to authenticated
  using (security.is_admin(auth.uid()))
  with check (security.is_admin(auth.uid()));

-- Delete: only admins can delete
create policy "students_delete_admin"
  on public.students for delete
  to authenticated
  using (security.is_admin(auth.uid()));