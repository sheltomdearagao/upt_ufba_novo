import React, { useState, useEffect } from 'react';
import { Card } from '../common/Card';
import { supabase, ADMIN_EMAIL, ADMIN_EMAILS } from '../../services/supabaseClient';

interface ResetPasswordPageProps {
  onLogin: (user: { role: 'admin' | 'student'; id?: string; name?: string }) => void;
  showToast: (message: string, type: 'success' | 'error') => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({ onLogin, showToast }) => {
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isRecoverySession, setIsRecoverySession] = useState(false);

  const isSupabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

  const toLower = (s?: string | null) => (s || '').toLowerCase();
  const adminList = ADMIN_EMAILS || [];
  const isAdminEmail = (em: string) => {
    const lower = toLower(em);
    return (ADMIN_EMAIL && lower === toLower(ADMIN_EMAIL)) || adminList.includes(lower);
  };

  const handleSendResetEmail = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isSupabaseConfigured) {
      showToast('Supabase não está configurado.', 'error');
      return;
    }
    if (!email) {
      showToast('Informe seu email para recuperar a senha.', 'error');
      return;
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}#type=recovery` });
      if (error) throw error;
      showToast('Email de recuperação enviado. Verifique sua caixa de entrada e spam.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao enviar recuperação de senha.', 'error');
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const getAuthParams = () => {
      const search = new URLSearchParams(window.location.search);
      const hashStr = window.location.hash?.startsWith('#') ? window.location.hash.slice(1) : window.location.hash || '';
      const hash = new URLSearchParams(hashStr);
      const get = (k: string) => hash.get(k) || search.get(k);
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
          setIsRecoverySession(true);
          showToast('Link de recuperação validado. Defina sua nova senha.', 'success');
          clearUrl();
          return;
        }
        if (token_hash) {
          const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash });
          if (error) throw error;
          setIsRecoverySession(true);
          showToast('Link de recuperação validado. Defina sua nova senha.', 'success');
          clearUrl();
        }
      } catch (e: any) {
        showToast(e?.message || 'Falha ao validar link de recuperação. Tente novamente.', 'error');
      }
    };

    if (type === 'recovery') {
      handleRecovery();
    }
  }, []);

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

      const { data } = await supabase.auth.getUser();
      const userEmail = toLower(data.user?.email);
      const isAdmin = !!userEmail && (toLower(ADMIN_EMAIL) === userEmail || adminList.map(toLower).includes(userEmail));
      const role: 'admin' | 'student' = isAdmin ? 'admin' : 'student';
      onLogin({ role, id: data.user?.id });
      setNewPassword('');
      showToast('Senha atualizada com sucesso. Você está conectado.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao definir nova senha.', 'error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Recuperar Senha</h1>
          <p className="mt-2 text-gray-600 dark:text-gray-300">Envie o email de recuperação ou defina sua nova senha se já estiver autenticado pelo link.</p>
        </div>

        <Card>
          <form onSubmit={handleSendResetEmail} className="space-y-4">
            <div>
              <label htmlFor="rp-email" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Email</label>
              <input id="rp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
            </div>
            <button type="submit" className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700">Enviar recuperação</button>
          </form>
        </Card>

        <div className="my-4" />

        <Card>
          <form onSubmit={handleApplyNewPassword} className="space-y-4">
            <div>
              <label htmlFor="rp-new" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Nova senha</label>
              <input id="rp-new" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
            </div>
            <button type="submit" className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white bg-green-600 hover:bg-green-700">Definir nova senha</button>
          </form>
        </Card>
      </div>
    </div>
  );
};