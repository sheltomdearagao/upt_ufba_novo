import React, { useState, useEffect } from 'react';
import { Card } from '../common/Card';
import { FileTextIcon } from '../Icons';
import { Student } from '../../types';
import { supabase, ensureProfileForUser, ADMIN_EMAIL, ADMIN_EMAILS } from '../../services/supabaseClient';

interface LoginPageProps {
  students: Student[];
  onLogin: (user: { role: 'admin' | 'student'; id?: string; name?: string; }) => void;
  showToast: (message: string, type: 'success' | 'error') => void;
  goToResetPassword?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ students, onLogin, showToast, goToResetPassword }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Turma fechada: modo somente login
  const authMode: 'sign_in' = 'sign_in';
  const setAuthMode = () => {};
  const [isResetMode, setIsResetMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const isSupabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
  // Diagnóstico de conectividade removido após retirar o banner

  const toLower = (s?: string | null) => (s || '').toLowerCase();
  const adminList = ADMIN_EMAILS || [];
  const isAdminEmail = (em: string) => {
    const lower = toLower(em);
    return (ADMIN_EMAIL && lower === toLower(ADMIN_EMAIL)) || adminList.includes(lower);
  };

  // Banner de status do sistema removido

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const getAuthParams = () => {
      const search = new URLSearchParams(window.location.search);
      const raw = window.location.hash?.startsWith('#') ? window.location.hash.slice(1) : (window.location.hash || '');
      const [hashMain, hashQuery] = raw.split('?');
      const hashParams = new URLSearchParams(hashMain || '');
      const hashQueryParams = new URLSearchParams(hashQuery || '');
      const get = (k: string) => hashParams.get(k) || hashQueryParams.get(k) || search.get(k);
      return {
        type: (get('type') || '').toLowerCase(),
        access_token: get('access_token') || '',
        refresh_token: get('refresh_token') || '',
        token_hash: get('token_hash') || '',
      };
    };

    const { type, access_token, refresh_token, token_hash } = getAuthParams();

    const clearUrl = () => {
      try { window.history.replaceState(null, '', window.location.pathname); } catch {}
    };

    const handleRecovery = async () => {
      try {
        if (access_token && refresh_token) {
          await supabase.auth.setSession({ access_token, refresh_token });
          setIsResetMode(true);
          clearUrl();
          return;
        }
        if (token_hash) {
          const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash });
          if (error) throw error;
          setIsResetMode(true);
          clearUrl();
        }
      } catch (e: any) {
        showToast(e?.message || 'Falha ao validar sessão de recuperação. Tente novamente.', 'error');
      }
    };

    const handleAuthLink = async (linkType: string) => {
      try {
        const verifyType = 'email';
        if (access_token && refresh_token) {
          await supabase.auth.setSession({ access_token, refresh_token });
        } else if (token_hash) {
          const { error } = await supabase.auth.verifyOtp({ type: verifyType as any, token_hash });
          if (error) throw error;
        }
        const { data } = await supabase.auth.getUser();
        const sbUser = data.user;
        if (sbUser) {
          await ensureProfileForUser({ id: sbUser.id, email: sbUser.email });
          const role: 'admin' | 'student' = isAdminEmail(sbUser.email || '') ? 'admin' : 'student';
          onLogin({ role, id: sbUser.id });
          showToast('Login realizado via link.', 'success');
          clearUrl();
        } else {
          showToast('Link inválido ou expirado. Solicite um novo link mágico.', 'error');
        }
      } catch (e: any) {
        showToast(e?.message || 'Falha ao validar link de autenticação.', 'error');
      }
    };

    if (type === 'recovery') {
      handleRecovery();
    } else if (access_token || token_hash || type === 'magiclink' || type === 'signup' || type === 'email') {
      handleAuthLink(type);
    }
  }, []);

// Diagnóstico removido completamente

  // Diagnóstico removido
  const handleSupabaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      showToast('Supabase não está configurado. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.', 'error');
      return;
    }
    try {
      // NÃO normalizar senha – aceitar qualquer senha definida pelo usuário
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      // Debug: inspecionar resposta
      console.log('[Login] signInWithPassword data:', data);

      // Fallback: se a sessão vier vazia, tentar obter o usuário atual
      const userFromSession = data.session?.user;
      const { data: getUserRes } = await supabase.auth.getUser();
      console.log('[Login] getUser after sign-in:', getUserRes);
      const sbUser = userFromSession || getUserRes.user;

      if (sbUser) {
        const userEmail = sbUser.email ?? '';
        await ensureProfileForUser({ id: sbUser.id, email: userEmail });
        const role: 'admin' | 'student' = isAdminEmail(userEmail) ? 'admin' : 'student';
        // Não enviar e-mail como nome; App usará placeholder e hidratará o nome real
        onLogin({ role, id: sbUser.id });
        showToast('Login realizado com sucesso.', 'success');
      } else {
        // Se não veio sessão e também não há erro, informar ao usuário
        showToast('Não foi possível efetuar login. Verifique seu email/senha e se o email está confirmado no Supabase.', 'error');
      }
    } catch (err: any) {
      const msg = typeof err?.message === 'string' ? err.message : '';
      if (msg.includes('Failed to fetch') || err?.name === 'TypeError') {
        showToast('Falha de conexão com o Supabase. Verifique VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY e sua rede.', 'error');
      } else {
        showToast(msg || 'Erro ao autenticar. Se você esqueceu, use “Esqueci minha senha”.', 'error');
      }
    }
  };

  const handleMagicLink = async () => {
    if (!isSupabaseConfigured) {
      showToast('Supabase não está configurado.', 'error');
      return;
    }
    if (!email) {
      showToast('Informe seu email para enviar o link mágico.', 'error');
      return;
    }
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/#type=magiclink`, shouldCreateUser: true },
      });
      if (error) throw error;
      showToast('Link mágico enviado. Verifique seu email (e a caixa de spam).', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao enviar link mágico.', 'error');
    }
  };

  const handleApplyNewPassword = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isSupabaseConfigured) {
      showToast('Supabase não está configurado.', 'error');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      showToast('A nova senha deve ter pelo menos 6 caracteres.', 'error');
      return;
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      // Opcional: já manter usuário logado e aplicar role correta
      const { data } = await supabase.auth.getUser();
      const userEmail = toLower(data.user?.email);
      const isAdmin = !!userEmail && (toLower(ADMIN_EMAIL) === userEmail || adminList.map(toLower).includes(userEmail));
      const role: 'admin' | 'student' = isAdmin ? 'admin' : 'student';
      // Não enviar e-mail como nome; App usará placeholder e hidratará o nome real
      onLogin({ role, id: data.user?.id });

      setIsResetMode(false);
      setAuthMode('sign_in');
      setPassword('');
      setNewPassword('');
      showToast('Senha atualizada com sucesso. Você está conectado.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao definir nova senha.', 'error');
    }
  };

  const handleResetPassword = async () => {
    if (!isSupabaseConfigured) {
      showToast('Supabase não está configurado.', 'error');
      return;
    }
    if (!email) {
      showToast('Informe seu email para recuperar a senha.', 'error');
      return;
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}#type=recovery`,
      });
      if (error) throw error;
      showToast('Email de recuperação enviado. Verifique seu email (e a caixa de spam).', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao enviar recuperação de senha.', 'error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
            <div className="inline-block p-4 bg-blue-100/70 dark:bg-blue-900/60 rounded-full mb-4 ring-2 ring-blue-300/40 dark:ring-blue-400/30 shadow-sm">
                 <FileTextIcon className="w-10 h-10 text-blue-600 dark:text-blue-400" />
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-indigo-400">Portal do Estudante</h1>
            <p className="mt-2 text-lg text-gray-700 dark:text-gray-300">Universidade Para Todos (UFBA)</p>
        </div>


        <div className="mt-6">
          <Card>
            <div className="mb-4">
              <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100">Entrar</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">Use seu email e senha para acessar.</p>

            </div>
            {isResetMode ? (
              <form onSubmit={handleApplyNewPassword} className="space-y-4">
                <div>
                  <label htmlFor="sb-new-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Nova senha</label>
                  <input id="sb-new-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                </div>
                <button
                  type="submit"
                  className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none"
                >
                  Definir nova senha
                </button>
              </form>
            ) : (
              <>
                <form onSubmit={handleSupabaseSubmit} className="space-y-4">
              <div>
                <label htmlFor="sb-email" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Email</label>
                <input id="sb-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
              </div>
              <div>
                <label htmlFor="sb-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Senha</label>
                <input id="sb-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
              </div>
              <button type="submit" className="w-full flex justify-center py-3 px-4 rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700">Entrar</button>
            </form>
                <div className="mt-4 grid grid-cols-1 gap-2">
                  <button onClick={handleMagicLink} className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700">Entrar com link mágico</button>
                  <button onClick={handleResetPassword} className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white bg-yellow-600 hover:bg-yellow-700">Esqueci minha senha</button>
                  {goToResetPassword && (
                    <button onClick={goToResetPassword} className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white bg-gray-600 hover:bg-gray-700">Ir para página de recuperação</button>
                  )}
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
