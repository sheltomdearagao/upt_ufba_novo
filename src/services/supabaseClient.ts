import { createClient } from '@supabase/supabase-js';
import type { Student, Simulado, Correction, Redacao, CorrecaoRedacao } from '../types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL as string | undefined;
export const ADMIN_EMAILS = (import.meta.env.VITE_ADMIN_EMAILS as string | undefined)?.split(',').map(e => e.trim().toLowerCase()) ?? [];
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  // Evitar expor chaves; apenas informar ausência de configuração
  console.warn('[Supabase] Variáveis de ambiente não configuradas: VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY.');
}

export const supabase = createClient(
  SUPABASE_URL ?? '',
  SUPABASE_ANON_KEY ?? '',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

export async function getCurrentUser() {
  try {
    // Prefer session to avoid transient getUser nulls on initial load
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (!sessionError && sessionData?.session?.user) {
      return sessionData.session.user;
    }
  } catch (e: any) {
    console.warn('[Supabase] getSession exception:', e?.message || String(e));
  }
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    console.warn('[Supabase] getUser error:', error.message);
  }
  return data?.user ?? null;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.warn('[Supabase] signOut error:', error.message);
  }
}

export async function ensureProfileForUser(user: { id: string; email?: string | null }) {
  try {
    if (!user?.id) return;
    const email = (user.email || '').toLowerCase();
    const isAdmin = (ADMIN_EMAIL && email === ADMIN_EMAIL.toLowerCase()) || ADMIN_EMAILS.includes(email);
    const role: 'admin' | 'student' = isAdmin ? 'admin' : 'student';
    const payload = { id: user.id, email: user.email ?? null, role };
    const { error } = await supabase.from('profiles').upsert(payload, { onConflict: 'id' });
    if (error) console.warn('[Supabase] ensureProfileForUser upsert error:', error.message);
  } catch (e: any) {
    console.warn('[Supabase] ensureProfileForUser exception:', e?.message || String(e));
  }
}

export async function getUserRoleFromProfiles(userId: string): Promise<'admin' | 'student' | null> {
  try {
    const { data, error } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle();
    if (error) {
      console.warn('[Supabase] getUserRoleFromProfiles error:', error.message);
      return null;
    }
    return (data?.role as 'admin' | 'student' | undefined) ?? null;
  } catch (e: any) {
    console.warn('[Supabase] getUserRoleFromProfiles exception:', e?.message || String(e));
    return null;
  }
}

// ---- Students CRUD ----
export async function listStudents(): Promise<Student[]> {
  try {
    const { data, error } = await supabase
      .from('students')
      .select('id, name')
      .order('name', { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row: any) => ({ id: String(row.id), name: String(row.name) }));
  } catch (e: any) {
    console.warn('[Supabase] listStudents error:', e?.message || String(e));
    throw e; // Propagar erro para a UI em vez de mascarar com lista vazia
  }
}

export async function upsertStudent(student: Student): Promise<void> {
  try {
    const payload = { id: student.id, name: student.name };
    const { error } = await supabase.from('students').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] upsertStudent error:', e?.message || String(e));
    throw e;
  }
}

export async function deleteStudentById(studentId: string): Promise<void> {
  try {
    const { error } = await supabase.from('students').delete().eq('id', studentId);
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] deleteStudentById error:', e?.message || String(e));
    throw e;
  }
}

// ---- Simulados CRUD ----
let SIMULADO_NAME_COLUMN: string | null = null;

async function getSimuladoNameColumn(): Promise<string> {
  // Com schema padronizado, usamos sempre a coluna 'name'
  SIMULADO_NAME_COLUMN = 'name';
  return 'name';
}

export async function listSimulados(params: { limit?: number; offset?: number; orderBy?: 'name' | 'created_at'; ascending?: boolean } = {}): Promise<Simulado[]> {
  try {
    const { limit = 100, offset = 0, orderBy = 'name', ascending = true } = params;
    let query = supabase
      .from('simulados')
      .select('id, name')
      .order(orderBy, { ascending });
    if (Number.isFinite(limit) && Number.isFinite(offset)) {
      query = query.range(offset, Math.max(offset, offset + limit - 1));
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((row: any) => ({ id: String(row.id), name: String(row.name) }));
  } catch (e: any) {
    console.warn('[Supabase] listSimulados error:', e?.message || String(e));
    throw e;
  }
}

export async function upsertSimulado(simulado: Simulado): Promise<void> {
  try {
    const payload: any = { id: simulado.id, name: simulado.name };
    const { error } = await supabase.from('simulados').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] upsertSimulado error:', e?.message || String(e));
    throw e;
  }
}

export async function deleteSimuladoById(simuladoId: string): Promise<void> {
  try {
    const { error } = await supabase.from('simulados').delete().eq('id', simuladoId);
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] deleteSimuladoById error:', e?.message || String(e));
    throw e;
  }
}

// ---- Corrections CRUD ----
function mapCorrectionRow(row: any): Correction {
  return {
    id: String(row.id),
    studentId: String(row.studentId ?? row.student_id),
    simuladoId: String(row.simuladoId ?? row.simulado_id),
    submittedAt: String(row.submittedAt ?? row.submitted_at ?? new Date().toISOString()),
    scores: row.scores ?? {},
    objectiveAverage: Number(row.objectiveAverage ?? row.objective_average ?? 0),
    generalAverage: Number(row.generalAverage ?? row.general_average ?? 0),
  };
}

export async function listCorrections(
  filters?: { simuladoId?: string; studentId?: string },
  params: { limit?: number; offset?: number; orderBy?: 'submitted_at' | 'general_average' | 'objective_average'; ascending?: boolean } = {}
): Promise<Correction[]> {
  try {
    const { limit = 100, offset = 0, orderBy = 'submitted_at', ascending = false } = params;
    let query = supabase.from('corrections').select('*');
    if (filters?.simuladoId) query = query.eq('simulado_id', filters.simuladoId);
    if (filters?.studentId) query = query.eq('student_id', filters.studentId);
    query = query.order(orderBy, { ascending });
    if (Number.isFinite(limit) && Number.isFinite(offset)) {
      query = query.range(offset, Math.max(offset, offset + limit - 1));
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(mapCorrectionRow);
  } catch (e: any) {
    console.warn('[Supabase] listCorrections error:', e?.message || String(e));
    throw e;
  }
}

export async function upsertCorrection(correction: Correction): Promise<void> {
  try {
    const payload: any = {
      id: correction.id,
      student_id: correction.studentId,
      simulado_id: correction.simuladoId,
      submitted_at: correction.submittedAt,
      scores: correction.scores,
      objective_average: correction.objectiveAverage,
      // Removed general_average to avoid 400 when column is absent in Supabase schema
    };

    const { error } = await supabase.from('corrections').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] upsertCorrection error:', e?.message || String(e));
    throw e;
  }
}

export async function upsertCorrectionsBulk(corrections: Correction[]): Promise<void> {
  try {
    if (!corrections.length) return;

    const payloads = corrections.map((correction) => ({
      id: correction.id,
      student_id: correction.studentId,
      simulado_id: correction.simuladoId,
      submitted_at: correction.submittedAt,
      scores: correction.scores,
      objective_average: correction.objectiveAverage,
      // Removed general_average to avoid 400 when column is absent in Supabase schema
    }));

    const { error } = await supabase.from('corrections').upsert(payloads, { onConflict: 'id' });
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] upsertCorrectionsBulk error:', e?.message || String(e));
    throw e;
  }
}

// ---- Redações (Temas) CRUD ----
export async function listRedacoes(params: { limit?: number; offset?: number; orderBy?: 'title' | 'id'; ascending?: boolean } = {}): Promise<Redacao[]> {
  try {
    const { limit = 100, offset = 0, orderBy = 'title', ascending = true } = params;
    let query = supabase
      .from('redacoes')
      .select('id, title, prompt')
      .order(orderBy, { ascending });
    if (Number.isFinite(limit) && Number.isFinite(offset)) {
      query = query.range(offset, Math.max(offset, offset + limit - 1));
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((row: any) => ({ id: String(row.id), title: String(row.title), prompt: String(row.prompt) }));
  } catch (e: any) {
    console.warn('[Supabase] listRedacoes error:', e?.message || String(e));
    throw e;
  }
}

export async function upsertRedacao(redacao: Redacao): Promise<void> {
  try {
    const payload = { id: redacao.id, title: redacao.title, prompt: redacao.prompt };
    const { error } = await supabase.from('redacoes').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] upsertRedacao error:', e?.message || String(e));
    throw e;
  }
}

export async function deleteRedacaoById(redacaoId: string): Promise<void> {
  try {
    const { error } = await supabase.from('redacoes').delete().eq('id', redacaoId);
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] deleteRedacaoById error:', e?.message || String(e));
    throw e;
  }
}

// ---- Correções de Redação CRUD ----
function mapCorrecaoRedacaoRow(row: any): CorrecaoRedacao {
  return {
    id: String(row.id),
    studentId: String(row.studentId ?? row.student_id),
    simuladoId: String(row.simuladoId ?? row.simulado_id),
    submittedAt: String(row.submittedAt ?? row.submitted_at ?? new Date().toISOString()),
    redacaoImageUrl: String(row.redacaoImageUrl ?? row.redacao_image_url ?? ''),
    scores: row.scores ?? { c1: 0, c2: 0, c3: 0, c4: 0, c5: 0 },
    finalScore: Number(row.finalScore ?? row.final_score ?? 0),
    situation: (row.situation ?? null) || undefined,
    observations: (row.observations ?? null) || undefined,
  };
}

export async function listCorrecoesRedacao(filters?: { simuladoId?: string; studentId?: string },
  params: { limit?: number; offset?: number; orderBy?: 'submitted_at' | 'final_score'; ascending?: boolean } = {}
): Promise<CorrecaoRedacao[]> {
  try {
    const { limit = 100, offset = 0, orderBy = 'submitted_at', ascending = false } = params;
    let query = supabase.from('correcoes_redacao').select('*');
    if (filters?.simuladoId) query = query.eq('simulado_id', filters.simuladoId);
    if (filters?.studentId) query = query.eq('student_id', filters.studentId);
    query = query.order(orderBy, { ascending });
    if (Number.isFinite(limit) && Number.isFinite(offset)) {
      query = query.range(offset, Math.max(offset, offset + limit - 1));
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(mapCorrecaoRedacaoRow);
  } catch (e: any) {
    console.warn('[Supabase] listCorrecoesRedacao error:', e?.message || String(e));
    throw e;
  }
}

export async function upsertCorrecaoRedacao(c: CorrecaoRedacao): Promise<void> {
  try {
    const payload = {
      id: c.id,
      student_id: c.studentId,
      simulado_id: c.simuladoId,
      submitted_at: c.submittedAt,
      redacao_image_url: c.redacaoImageUrl,
      scores: c.scores,
      final_score: c.finalScore,
      situation: c.situation ?? null,
      observations: c.observations ?? null,
    };
    const { error } = await supabase.from('correcoes_redacao').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] upsertCorrecaoRedacao error:', e?.message || String(e));
    throw e;
  }
}