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
  SUPABASE_ANON_KEY ?? ''
);

export async function getCurrentUser() {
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
  // Try cache first
  if (SIMULADO_NAME_COLUMN) return SIMULADO_NAME_COLUMN;

  const candidates = ['name', 'title', 'nome'];

  // Try to infer from an existing row (if any)
  try {
    const { data } = await supabase.from('simulados').select('*').limit(1);
    const sample = Array.isArray(data) && data.length > 0 ? data[0] : null;
    if (sample) {
      const found = candidates.find((c) => Object.prototype.hasOwnProperty.call(sample, c));
      if (found) {
        SIMULADO_NAME_COLUMN = found;
        return found;
      }
    }
  } catch (e) {
    // ignore and proceed to sequential probing
  }

  // Sequentially probe columns by attempting a simple select
  for (const col of candidates) {
    try {
      const { error } = await supabase.from('simulados').select(`id, ${col}`).limit(1);
      if (!error) {
        SIMULADO_NAME_COLUMN = col;
        return col;
      }
    } catch (e) {
      // continue trying other candidates
    }
  }

  // Fallback: default to 'name' (operations will still attempt alternatives if this fails)
  SIMULADO_NAME_COLUMN = 'name';
  return SIMULADO_NAME_COLUMN;
}

export async function listSimulados(): Promise<Simulado[]> {
  try {
    const firstGuess = await getSimuladoNameColumn();
    const preferredOrder = [firstGuess, 'name', 'title', 'nome'].filter(Boolean);
    const uniqueCandidates = Array.from(new Set(preferredOrder));

    let lastError: any = null;
    for (const nameCol of uniqueCandidates) {
      try {
        const { data, error } = await supabase
          .from('simulados')
          .select(`id, ${nameCol}`)
          .order(nameCol, { ascending: true });
        if (error) {
          lastError = error;
          continue;
        }
        SIMULADO_NAME_COLUMN = nameCol; // cache the working column
        return (data ?? []).map((row: any) => ({ id: String(row.id), name: String(row[nameCol]) }));
      } catch (e: any) {
        lastError = e;
      }
    }

    if (lastError) throw lastError;
    return [];
  } catch (e: any) {
    console.warn('[Supabase] listSimulados error:', e?.message || String(e));
    return [];
  }
}

export async function upsertSimulado(simulado: Simulado): Promise<void> {
  const firstGuess = await getSimuladoNameColumn();
  const preferredOrder = [firstGuess, 'name', 'title', 'nome'].filter(Boolean);
  const uniqueCandidates = Array.from(new Set(preferredOrder));

  let lastError: any = null;
  for (const nameCol of uniqueCandidates) {
    try {
      const payload: any = { id: simulado.id };
      payload[nameCol] = simulado.name;
      const { error } = await supabase.from('simulados').upsert(payload, { onConflict: 'id' });
      if (!error) {
        SIMULADO_NAME_COLUMN = nameCol; // cache the working column
        return;
      }
      lastError = error;
    } catch (e: any) {
      lastError = e;
    }
  }

  console.warn('[Supabase] upsertSimulado error:', lastError?.message || String(lastError));
  throw lastError ?? new Error('Falha ao salvar prova: não foi possível determinar a coluna de nome.');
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

export async function listCorrections(filters?: { simuladoId?: string; studentId?: string }): Promise<Correction[]> {
  try {
    let query = supabase.from('corrections').select('*');
    if (filters?.simuladoId) query = query.eq('simulado_id', filters.simuladoId);
    if (filters?.studentId) query = query.eq('student_id', filters.studentId);
    const { data, error } = await query.order('submitted_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapCorrectionRow);
  } catch (e: any) {
    console.warn('[Supabase] listCorrections error:', e?.message || String(e));
    return [];
  }
}

export async function upsertCorrection(correction: Correction): Promise<void> {
  try {
    // Detect existing average columns dynamically to avoid schema errors
    const objectiveCandidates = ['objective_average','objectiveAverage','media_objetiva','objetiva_media','objective_avg','avg_objective'];
    const generalCandidates = ['general_average','generalAverage','media_geral','geral_media','general_avg','avg_general'];

    let objCol: string | null = null;
    let genCol: string | null = null;

    // Try to infer from an existing row
    try {
      const { data } = await supabase.from('corrections').select('*').limit(1);
      const sample = Array.isArray(data) && data.length > 0 ? data[0] : null;
      if (sample) {
        objCol = objectiveCandidates.find((c) => Object.prototype.hasOwnProperty.call(sample, c)) || null;
        genCol = generalCandidates.find((c) => Object.prototype.hasOwnProperty.call(sample, c)) || null;
      }
    } catch {}

    // Sequential probing if inference failed
    if (!objCol) {
      for (const c of objectiveCandidates) {
        try {
          const { error } = await supabase.from('corrections').select(`id, ${c}`).limit(1);
          if (!error) { objCol = c; break; }
        } catch {}
      }
    }
    if (!genCol) {
      for (const c of generalCandidates) {
        try {
          const { error } = await supabase.from('corrections').select(`id, ${c}`).limit(1);
          if (!error) { genCol = c; break; }
        } catch {}
      }
    }

    const payload: any = {
      id: correction.id,
      student_id: correction.studentId,
      simulado_id: correction.simuladoId,
      submitted_at: correction.submittedAt,
      scores: correction.scores,
    };
    if (objCol) payload[objCol] = correction.objectiveAverage;
    if (genCol) payload[genCol] = correction.generalAverage;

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

    // Detect existing average columns dynamically once for bulk
    const objectiveCandidates = ['objective_average','objectiveAverage','media_objetiva','objetiva_media','objective_avg','avg_objective'];
    const generalCandidates = ['general_average','generalAverage','media_geral','geral_media','general_avg','avg_general'];

    let objCol: string | null = null;
    let genCol: string | null = null;

    try {
      const { data } = await supabase.from('corrections').select('*').limit(1);
      const sample = Array.isArray(data) && data.length > 0 ? data[0] : null;
      if (sample) {
        objCol = objectiveCandidates.find((c) => Object.prototype.hasOwnProperty.call(sample, c)) || null;
        genCol = generalCandidates.find((c) => Object.prototype.hasOwnProperty.call(sample, c)) || null;
      }
    } catch {}

    if (!objCol) {
      for (const c of objectiveCandidates) {
        try {
          const { error } = await supabase.from('corrections').select(`id, ${c}`).limit(1);
          if (!error) { objCol = c; break; }
        } catch {}
      }
    }
    if (!genCol) {
      for (const c of generalCandidates) {
        try {
          const { error } = await supabase.from('corrections').select(`id, ${c}`).limit(1);
          if (!error) { genCol = c; break; }
        } catch {}
      }
    }

    const payload = corrections.map(c => {
      const row: any = {
        id: c.id,
        student_id: c.studentId,
        simulado_id: c.simuladoId,
        submitted_at: c.submittedAt,
        scores: c.scores,
      };
      if (objCol) row[objCol] = c.objectiveAverage;
      if (genCol) row[genCol] = c.generalAverage;
      return row;
    });

    const { error } = await supabase.from('corrections').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
  } catch (e: any) {
    console.warn('[Supabase] upsertCorrectionsBulk error:', e?.message || String(e));
    throw e;
  }
}

// ---- Redações (Temas) CRUD ----
export async function listRedacoes(): Promise<Redacao[]> {
  try {
    const { data, error } = await supabase
      .from('redacoes')
      .select('id, title, prompt')
      .order('title', { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row: any) => ({ id: String(row.id), title: String(row.title), prompt: String(row.prompt) }));
  } catch (e: any) {
    console.warn('[Supabase] listRedacoes error:', e?.message || String(e));
    return [];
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

export async function listCorrecoesRedacao(filters?: { simuladoId?: string; studentId?: string }): Promise<CorrecaoRedacao[]> {
  try {
    let query = supabase.from('correcoes_redacao').select('*');
    if (filters?.simuladoId) query = query.eq('simulado_id', filters.simuladoId);
    if (filters?.studentId) query = query.eq('student_id', filters.studentId);
    const { data, error } = await query.order('submitted_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapCorrecaoRedacaoRow);
  } catch (e: any) {
    console.warn('[Supabase] listCorrecoesRedacao error:', e?.message || String(e));
    return [];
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