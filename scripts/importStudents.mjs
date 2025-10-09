#!/usr/bin/env node
/**
 * Bulk import students: create Supabase Auth users and insert into 'students' table.
 * Usage: node scripts/importStudents.mjs <csv_path>
 * CSV format (header required): name,email,cpf
 * Password used: digits-only CPF.
 *
 * ENV required (do NOT commit these):
 * - SUPABASE_URL
 * - SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

function normalizeCpf(cpf) {
  return String(cpf || '').replace(/\D/g, '');
}

function parseCsv(content) {
  const lines = content.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length === 0) return [];
  const header = lines[0].split(',').map(h => h.trim().toLowerCase());
  // aceitar tanto 'name' quanto 'nome'
  const idxName = header.indexOf('name') >= 0 ? header.indexOf('name') : header.indexOf('nome');
  const idxEmail = header.indexOf('email');
  const idxCpf = header.indexOf('cpf');
  if (idxName < 0 || idxEmail < 0 || idxCpf < 0) {
    throw new Error('CSV deve conter cabeçalho: name/nome,email,cpf');
  }
  return lines.slice(1).map((line, i) => {
    const cols = line.split(',').map(c => c.trim());
    let name = cols[idxName] || '';
    let email = cols[idxEmail] || '';
    let cpf = cols[idxCpf] || '';
    // converter literal 'null' para vazio
    if (name.toLowerCase() === 'null') name = '';
    if (email.toLowerCase() === 'null') email = '';
    if (cpf.toLowerCase() === 'null') cpf = '';
    return {
      line: i + 2,
      name,
      email,
      cpf,
    };
  });
}

async function main() {
  const csvPath = process.argv[2];
  if (!csvPath) {
    console.error('Uso: node scripts/importStudents.mjs <csv_path>');
    process.exit(1);
  }
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente.');
    process.exit(1);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const content = fs.readFileSync(path.resolve(csvPath), 'utf8');
  const rows = parseCsv(content);
  console.log(`Lendo ${rows.length} alunos do CSV...`);

  // Deduplicar por e-mail, priorizando CPF completo (11 dígitos)
  const byEmail = new Map();
  for (const r of rows) {
    const emailLower = (r.email || '').toLowerCase();
    if (!emailLower) continue;
    const cpfDigits = normalizeCpf(r.cpf);
    const existing = byEmail.get(emailLower);
    if (!existing) {
      byEmail.set(emailLower, r);
    } else {
      const existingDigits = normalizeCpf(existing.cpf);
      const currentComplete = cpfDigits.length === 11;
      const existingComplete = existingDigits.length === 11;
      if (currentComplete && !existingComplete) {
        byEmail.set(emailLower, r);
      }
    }
  }

  let ok = 0, fail = 0;
  for (const row of byEmail.values()) {
    const email = row.email.toLowerCase();
    const name = row.name.trim();
    const cpfDigits = normalizeCpf(row.cpf);
    const isCpfComplete = cpfDigits.length === 11;
    const password = isCpfComplete ? cpfDigits : '12345678';
    if (!email || !name) {
      console.warn(`Linha ${row.line}: dados inválidos (name/email). Pulando.`);
      fail++;
      continue;
    }
    try {
      // Verificar se já existe perfil com este e-mail
      const { data: profData, error: profErr } = await supabase
        .from('profiles')
        .select('id, email, role')
        .eq('email', email)
        .limit(1);
      if (profErr) throw profErr;
      const existingProfile = Array.isArray(profData) && profData.length > 0 ? profData[0] : null;

      let userId;
      if (existingProfile) {
        userId = existingProfile.id;
        // Atualizar senha para CPF (digitos) para padronizar
        const { error: updErr } = await supabase.auth.admin.updateUserById(userId, { password });
        if (updErr) throw updErr;
      } else {
        // Criar novo usuário
        const { data: created, error: createError } = await supabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });
        if (createError) throw createError;
        userId = created.user.id;
      }

      // Inserir/atualizar students (id=auth user id, name)
      const { error: insertError } = await supabase
        .from('students')
        .upsert({ id: userId, name }, { onConflict: 'id' });
      if (insertError) throw insertError;

      // Garantir perfil com role student e e-mail
      const { error: profileError } = await supabase
        .from('profiles')
        .upsert({ id: userId, email, role: 'student' }, { onConflict: 'id' });
      if (profileError) throw profileError;

      ok++;
      console.log(`${existingProfile ? 'ATUALIZADO' : 'OK'}: ${name} <${email}> (id=${userId})`);
    } catch (e) {
      fail++;
      console.error(`ERRO [linha ${row.line}]: ${name} <${email}> - ${e.message || e}`);
    }
  }
  console.log(`Concluído. Sucesso: ${ok}, Falhas: ${fail}`);
}

main().catch(err => { console.error(err); process.exit(1); });