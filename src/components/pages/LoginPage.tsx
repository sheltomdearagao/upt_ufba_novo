import React, { useState, useEffect } from 'react';
import { Card } from '../common/Card';
import { FileTextIcon } from '../Icons';
import { Student } from '../../types';
import { supabase, ensureProfileForUser, ADMIN_EMAIL, ADMIN_EMAILS } from '../../services/supabaseClient';

interface LoginPageProps {
  students: Student[];
  onLogin: (user: { role: 'admin' | 'student'; id?: string; name?: string; }) => void;
  showToast: (message: string, type: 'success' | 'error') => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ students, onLogin, showToast }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'sign_in' | 'sign_up'>('sign_in');
  const [isResetMode, setIsResetMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const isSupabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

  const toLower = (s?: string | null) => (s || '').toLowerCase();
  const adminList = ADMIN_EMAILS || [];
  const isAdminEmail = (em: string) => {
    const lower = toLower(em);
    return (ADMIN_EMAIL && lower === toLower(ADMIN_EMAIL)) || adminList.includes(lower);
  };

  // Indicadores de validação das variáveis de ambiente
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  const maskedKey = envKey ? `${envKey.slice(0, 8)}...${envKey.slice(-6)}` : 'não definida';
  let envDomain = 'não definida';
  try {
    envDomain = envUrl ? new URL(envUrl).hostname : 'não definida';
  } catch {
    envDomain = 'URL inválida';
  }

  const [connectivity, setConnectivity] = useState<'unknown' | 'ok' | 'blocked'>('unknown');

  useEffect(() => {
    const hash = window.location.hash || '';
    const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const type = params.get('type');

    if (type === 'recovery') {
      const access_token = params.get('access_token');
      const refresh_token = params.get('refresh_token');

      (async () => {
        try {
          if (access_token && refresh_token) {
            await supabase.auth.setSession({ access_token, refresh_token });
            setIsResetMode(true);
            window.history.replaceState(null, '', window.location.pathname);
          } else {
            const sp = new URLSearchParams(window.location.search);
            const token_hash = sp.get('token_hash') || params.get('token_hash');
            if (token_hash) {
              const { error } = await supabase.auth.verifyOtp({
                type: 'recovery',
                token_hash,
              });
              if (!error) {
                setIsResetMode(true);
              } else {
                showToast(error.message || 'Falha ao verificar link de recuperação.', 'error');
              }
            }
          }
        } catch (e: any) {
          showToast(e?.message || 'Falha ao validar sessão de recuperação. Tente novamente.', 'error');
        }
      })();
    }
  }, []);

  useEffect(() => {
    const testConnectivity = async () => {
      if (!envUrl) { setConnectivity('unknown'); return; }
      try {
        // Tentativa de fetch ao endpoint de ping público (sem credenciais)
        const resp = await fetch(`${envUrl}/rest/v1/`, { method: 'GET' });
        // Considerar qualquer resposta HTTP como conectividade OK (mesmo 401/403/404)
        if (resp && typeof resp.status === 'number') {
          setConnectivity('ok');
        } else {
          setConnectivity('blocked');
        }
      } catch (e) {
        setConnectivity('blocked');
      }
    };
    testConnectivity();
  }, [envUrl]);

  // Diagnóstico removido
  const handleSupabaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      showToast('Supabase não está configurado. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.', 'error');
      return;
    }
    try {
      if (authMode === 'sign_up') {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session?.user) {
          const userEmail = data.session.user.email ?? '';
          await ensureProfileForUser({ id: data.session.user.id, email: userEmail });
          const role: 'admin' | 'student' = isAdminEmail(userEmail) ? 'admin' : 'student';
          onLogin({ role, id: data.session.user.id, name: userEmail });
          showToast('Cadastro realizado e sessão iniciada.', 'success');
        } else {
          showToast('Cadastro realizado. Verifique seu email para confirmação.', 'success');
          setAuthMode('sign_in');
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data.session?.user) {
          const userEmail = data.session.user.email ?? '';
          await ensureProfileForUser({ id: data.session.user.id, email: userEmail });
          const role: 'admin' | 'student' = isAdminEmail(userEmail) ? 'admin' : 'student';
          onLogin({ role, id: data.session.user.id, name: userEmail });
          showToast('Login realizado com sucesso.', 'success');
        }
      }
    } catch (err: any) {
      const msg = typeof err?.message === 'string' ? err.message : '';
      if (msg.toLowerCase().includes('already registered')) {
        showToast('Este email já possui conta. Use Entrar com link mágico ou Esqueci minha senha.', 'error');
        setAuthMode('sign_in');
        return;
      }
      if (msg.includes('Failed to fetch') || err?.name === 'TypeError') {
        showToast('Falha de conexão com o Supabase. Verifique VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY e sua rede.', 'error');
      } else {
        showToast(msg || 'Erro ao autenticar.', 'error');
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
        options: { emailRedirectTo: window.location.origin },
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
      onLogin({ role, id: data.user?.id, name: data.user?.email });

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
        redirectTo: window.location.origin,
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
            <div className="inline-block p-4 bg-blue-100 dark:bg-blue-900 rounded-full mb-4">
                 <FileTextIcon className="w-10 h-10 text-blue-600 dark:text-blue-400" />
            </div>
            <h1 className="text-4xl font-extrabold text-gray-800 dark:text-gray-100 tracking-tight">AI Test Correction System</h1>
            <p className="mt-3 text-lg text-gray-500 dark:text-gray-400">A correção simplificada, inteligente e rápida.</p>
        </div>


        <div className="mt-6">
          <Card>
            <div className="mb-4">
              <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100">Entrar</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">Use seu email e senha para acessar.</p>
               {/* Indicador de configuração do Supabase */}
               <div className="mt-2 text-xs rounded-md p-2 border dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                 <span className="font-medium">Supabase:</span> {isSupabaseConfigured ? (
                   <>
                     <span className="ml-1 text-green-600">configurado</span>
                     <span className="ml-2 text-gray-600 dark:text-gray-300">Domínio:</span> <span className="text-gray-800 dark:text-gray-100">{envDomain}</span>
                     <span className="ml-2 text-gray-600 dark:text-gray-300">Anon Key:</span> <span className="text-gray-800 dark:text-gray-100">{maskedKey}</span>
                     <span className="ml-2 text-gray-600 dark:text-gray-300">Conectividade:</span> {connectivity === 'ok' ? (
                       <span className="text-green-600">ok</span>
                     ) : connectivity === 'blocked' ? (
                       <span className="text-red-600">bloqueada</span>
                     ) : (
                       <span className="text-yellow-600">desconhecida</span>
                     )}
                     {/* Diagnóstico removido */}
                   </>
                 ) : (
                   <span className="ml-1 text-red-600">não configurado</span>
                 )}
               </div>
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
              <button
                type="submit"
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none"
              >
                {authMode === 'sign_up' ? 'Cadastrar' : 'Entrar'}
              </button>
                </form>

                <div className="mt-3 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={handleMagicLink}
                className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
              >
                Entrar com link mágico
              </button>
              <button
                type="button"
                onClick={handleResetPassword}
                className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white bg-gray-600 hover:bg-gray-700"
              >
                Esqueci minha senha
              </button>
            </div>

            <div className="mt-3 text-center text-sm text-gray-600 dark:text-gray-300">
              {authMode === 'sign_in' ? (
                <button className="underline" onClick={() => setAuthMode('sign_up')}>
                  Não tem conta? Cadastre-se
                </button>
              ) : (
                <button className="underline" onClick={() => setAuthMode('sign_in')}>
                  Já tem conta? Fazer login
                </button>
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
