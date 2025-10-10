-- UPT UFBA: Schema base para salvar Provas (Simulados), Notas (Corrections) e Redações.
-- Execute este script no SQL Editor do seu projeto Supabase (uma vez). É idempotente.

-- 0) Função de admin e schema privado de segurança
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

-- 1) Tabelas principais
-- PERFIS: vínculo com auth.users e papel (admin/student)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  role text not null default 'student' check (role in ('admin','student'))
);

-- ALUNOS: id = auth.uid(); nome do aluno
create table if not exists public.students (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null
);

-- SIMULADOS: provas criadas no app
create schema if not exists security;
-- Garantir função de geração de UUID
create extension if not exists pgcrypto;
create table if not exists public.simulados (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- REDAÇÕES: temas de redação para correção
create table if not exists public.redacoes (
  id text primary key,
  title text not null,
  prompt text not null
);

-- CORREÇÕES OBJETIVAS: notas por área, médias e vínculo aluno/prova
create table if not exists public.corrections (
  id text primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  simulado_id uuid not null references public.simulados(id) on delete cascade,
  submitted_at timestamptz not null default now(),
  scores jsonb not null default '{}'::jsonb,
  objective_average numeric,
  general_average numeric
);

-- CORREÇÕES DE REDAÇÃO: notas por competência, nota final e vínculo aluno/prova
create table if not exists public.correcoes_redacao (
  id text primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  simulado_id uuid not null references public.simulados(id) on delete cascade,
  submitted_at timestamptz not null default now(),
  redacao_image_url text,
  scores jsonb not null default '{}'::jsonb,
  final_score numeric,
  situation text,
  observations text
);

-- 2) Índices para filtros comuns (relatórios)
create index if not exists corrections_student_idx on public.corrections(student_id);
create index if not exists corrections_simulado_idx on public.corrections(simulado_id);
create index if not exists correcoes_redacao_student_idx on public.correcoes_redacao(student_id);
create index if not exists correcoes_redacao_simulado_idx on public.correcoes_redacao(simulado_id);

-- 3) Habilitar RLS
alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.simulados enable row level security;
alter table public.redacoes enable row level security;
alter table public.corrections enable row level security;
alter table public.correcoes_redacao enable row level security;

-- 4) Remover políticas existentes para evitar conflitos (idempotente)
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', r.policyname);
  END LOOP;
END $$;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.students', r.policyname);
  END LOOP;
END $$;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'simulados' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.simulados', r.policyname);
  END LOOP;
END $$;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'redacoes' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.redacoes', r.policyname);
  END LOOP;
END $$;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'corrections' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.corrections', r.policyname);
  END LOOP;
END $$;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'correcoes_redacao' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.correcoes_redacao', r.policyname);
  END LOOP;
END $$;

-- 5) Novas políticas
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

-- SIMULADOS (provas)
create policy "simulados_select_all"
  on public.simulados for select
  to authenticated
  using (true);

create policy "simulados_insert_admin"
  on public.simulados for insert
  to authenticated
  with check (security.is_admin(auth.uid()));

create policy "simulados_update_admin"
  on public.simulados for update
  to authenticated
  using (security.is_admin(auth.uid()))
  with check (security.is_admin(auth.uid()));

create policy "simulados_delete_admin"
  on public.simulados for delete
  to authenticated
  using (security.is_admin(auth.uid()));

-- REDAÇÕES (temas)
create policy "redacoes_select_all"
  on public.redacoes for select
  to authenticated
  using (true);

create policy "redacoes_insert_admin"
  on public.redacoes for insert
  to authenticated
  with check (security.is_admin(auth.uid()));

create policy "redacoes_update_admin"
  on public.redacoes for update
  to authenticated
  using (security.is_admin(auth.uid()))
  with check (security.is_admin(auth.uid()));

create policy "redacoes_delete_admin"
  on public.redacoes for delete
  to authenticated
  using (security.is_admin(auth.uid()));

-- CORRECTIONS (notas objetivas)
create policy "corrections_select_own"
  on public.corrections for select
  to authenticated
  using (student_id = auth.uid());

create policy "corrections_select_admin"
  on public.corrections for select
  to authenticated
  using (security.is_admin(auth.uid()));

create policy "corrections_insert_admin"
  on public.corrections for insert
  to authenticated
  with check (security.is_admin(auth.uid()));

create policy "corrections_update_admin"
  on public.corrections for update
  to authenticated
  using (security.is_admin(auth.uid()))
  with check (security.is_admin(auth.uid()));

create policy "corrections_delete_admin"
  on public.corrections for delete
  to authenticated
  using (security.is_admin(auth.uid()));

-- CORREÇÕES DE REDAÇÃO
create policy "correcoes_redacao_select_own"
  on public.correcoes_redacao for select
  to authenticated
  using (student_id = auth.uid());

create policy "correcoes_redacao_select_admin"
  on public.correcoes_redacao for select
  to authenticated
  using (security.is_admin(auth.uid()));

create policy "correcoes_redacao_insert_admin"
  on public.correcoes_redacao for insert
  to authenticated
  with check (security.is_admin(auth.uid()));

create policy "correcoes_redacao_update_admin"
  on public.correcoes_redacao for update
  to authenticated
  using (security.is_admin(auth.uid()))
  with check (security.is_admin(auth.uid()));

create policy "correcoes_redacao_delete_admin"
  on public.correcoes_redacao for delete
  to authenticated
  using (security.is_admin(auth.uid()));