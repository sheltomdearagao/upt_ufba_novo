import React, { useState, useEffect } from 'react';
import { AdminLayout } from './components/AdminLayout';
import { StudentLayout } from './components/StudentLayout'; 
import { DashboardPage } from './components/pages/DashboardPage';
import { StudentsPage } from './components/pages/StudentsPage';
import { SimuladosPage } from './components/pages/SimuladosPage';
import { EnterScoresPage } from './components/pages/UploadPage'; // Repurposed UploadPage
import { ReportsPage } from './components/pages/ReportsPage';
import { Toast } from './components/common/Toast';
import { Student, Simulado, Correction, Redacao, CorrecaoRedacao } from './types';
import { CorrigirRedacaoPage } from './components/pages/CorrigirRedacaoPage';
import { LoginPage } from './components/pages/LoginPage';
import { StudentDashboardPage } from './components/pages/student/StudentDashboardPage';
import { StudentResultsPage } from './components/pages/student/StudentResultsPage';
import { StudentEssaysPage } from './components/pages/student/StudentEssaysPage';
import { StudentEssayTopicsPage } from './components/pages/student/StudentEssayTopicsPage';
import { supabase, getCurrentUser, signOut, ensureProfileForUser, getUserRoleFromProfiles, isSupabaseConfigured, listStudents, listSimulados, listCorrections, listRedacoes, listCorrecoesRedacao } from './services/supabaseClient';
import { Spinner } from './components/common/Spinner';
import { ResetPasswordPage } from './components/pages/ResetPasswordPage';

type ActivePage = string | { page: string; [key: string]: any };
type User = { role: 'admin' | 'student'; id?: string; name?: string; };

const useLocalStorage = <T,>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] => {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.error(error);
      return initialValue;
    }
  });

  const setValue: React.Dispatch<React.SetStateAction<T>> = (value) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error(error);
    }
  };

  return [storedValue, setValue];
};

const App = () => {
    const [user, setUser] = useState<User | null>(null);
    const [activePage, setActivePage] = useState<ActivePage>('dashboard');
    const [students, setStudents] = useLocalStorage<Student[]>('students', []);
    const [simulados, setSimulados] = useLocalStorage<Simulado[]>('simulados', []);
    const [corrections, setCorrections] = useLocalStorage<Correction[]>('corrections', []);
    const [redacoes, setRedacoes] = useLocalStorage<Redacao[]>('redacoes', []);
    const [correcoesRedacao, setCorrecoesRedacao] = useLocalStorage<CorrecaoRedacao[]>('correcoesRedacao', []);
    const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
    const [localAuth, setLocalAuth] = useState(false);
    const [isHydrating, setIsHydrating] = useState(false);

    // Atualizar nome do usuário com nome do aluno cadastrado, evitando sobrescrever com e-mails ou placeholders
    useEffect(() => {
        if (user?.id) {
            const s = students.find(st => st.id === user.id);
            const candidate = s?.name?.trim();
            const isEmail = !!candidate && candidate.includes('@');
            const isPlaceholder = !!candidate && ['usuário','aluno'].includes(candidate.toLowerCase());
            if (candidate && !isEmail && !isPlaceholder && candidate !== user.name) {
                setUser(prev => prev ? { ...prev, name: candidate } : prev);
            }
        }
    }, [students, user?.id]);

    useEffect(() => {
        if (students.length === 0) {
            setStudents([{ id: 'default-student-01', name: 'Aluno Demonstrativo' }]);
        }
    }, [localAuth]);

    // Sincronizar sessão do Supabase
    useEffect(() => {
        if (!isSupabaseConfigured || localAuth) return;

        const init = async () => {
            const sUser = await getCurrentUser();
            if (sUser) {
                await ensureProfileForUser({ id: sUser.id, email: sUser.email });
                const email = (sUser.email || '').toLowerCase();
                const adminEmails = (import.meta.env.VITE_ADMIN_EMAILS as string | undefined)?.split(',').map(e => e.trim().toLowerCase()) ?? [];
                const defaultRole: 'admin' | 'student' = (import.meta.env.VITE_ADMIN_EMAIL && email === String(import.meta.env.VITE_ADMIN_EMAIL).toLowerCase()) || adminEmails.includes(email) ? 'admin' : 'student';
                const storedRole = await getUserRoleFromProfiles(sUser.id);
                const role: 'admin' | 'student' = defaultRole === 'admin' ? 'admin' : (storedRole ?? 'student');
                const ensureStudent = (id: string, name?: string) => {
                    setStudents(prev => {
                        if (prev.find(s => s.id === id)) return prev;
                        return [...prev, { id, name: name || 'Aluno' }];
                    });
                };
                ensureStudent(sUser.id);
                const mapped = { role, id: sUser.id, name: user?.name || 'Aluno' } as User;
                setUser(mapped);
                setActivePage('dashboard');

                // Hidratar dados do Supabase
                try {
                    setIsHydrating(true);
                    const [remoteStudents, remoteSimulados, remoteCorrections, remoteRedacoes, remoteCorrecoesRedacao] = await Promise.all([
                        listStudents(),
                        listSimulados(),
                        listCorrections(),
                        listRedacoes(),
                        listCorrecoesRedacao()
                    ]);
                    setStudents(prev => {
                        const map = new Map(prev.map(s => [s.id, s]));
                        remoteStudents.forEach(s => map.set(s.id, s));
                        return Array.from(map.values());
                    });
                    // Atualizar nome do usuário com base nos alunos remotos (init)
                    {
                        const me = remoteStudents.find(s => s.id === sUser.id);
                        if (me) {
                            const candidate = (me.name || '').trim();
                            const isEmail = !!candidate && candidate.includes('@');
                            const isPlaceholder = !!candidate && ['usuário','aluno'].includes(candidate.toLowerCase());
                            if (candidate && !isEmail && !isPlaceholder) {
                                setUser(prev => prev ? { ...prev, name: candidate } : prev);
                            }
                        }
                    }
                    setSimulados(prev => {
                        const map = new Map(prev.map(s => [s.id, s]));
                        remoteSimulados.forEach(s => map.set(s.id, s));
                        return Array.from(map.values());
                    });
                    setCorrections(prev => {
                        const map = new Map(prev.map(c => [c.id, c]));
                        remoteCorrections.forEach(c => map.set(c.id, c));
                        return Array.from(map.values());
                    });
                    setRedacoes(prev => {
                        const map = new Map(prev.map(r => [r.id, r]));
                        remoteRedacoes.forEach(r => map.set(r.id, r));
                        return Array.from(map.values());
                    });
                    setCorrecoesRedacao(prev => {
                        const map = new Map(prev.map(c => [c.id, c]));
                        remoteCorrecoesRedacao.forEach(c => map.set(c.id, c));
                        return Array.from(map.values());
                    });
                } catch (e: any) {
                    console.warn('[Supabase] hydration error:', e?.message || String(e));
                    setToast({ message: `Erro ao carregar dados do Supabase: ${e?.message || 'Falha desconhecida'}`, type: 'error' });
                } finally {
                    setIsHydrating(false);
                }
            }
        };
        init();

        const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, session) => {
            if (localAuth) return;
            const sUser = session?.user;
            if (sUser) {
                await ensureProfileForUser({ id: sUser.id, email: sUser.email });
                const email = (sUser.email || '').toLowerCase();
                const adminEmails = (import.meta.env.VITE_ADMIN_EMAILS as string | undefined)?.split(',').map(e => e.trim().toLowerCase()) ?? [];
                const defaultRole: 'admin' | 'student' = (import.meta.env.VITE_ADMIN_EMAIL && email === String(import.meta.env.VITE_ADMIN_EMAIL).toLowerCase()) || adminEmails.includes(email) ? 'admin' : 'student';
                const storedRole = await getUserRoleFromProfiles(sUser.id);
                const role: 'admin' | 'student' = defaultRole === 'admin' ? 'admin' : (storedRole ?? 'student');
                const ensureStudent = (id: string, name?: string) => {
                    setStudents(prev => {
                        if (prev.find(s => s.id === id)) return prev;
                        return [...prev, { id, name: name || 'Aluno' }];
                    });
                };
                ensureStudent(sUser.id);
                setUser(prev => ({ role, id: sUser.id, name: prev?.name || 'Aluno' }));

                // Hidratar dados do Supabase
                try {
                    setIsHydrating(true);
                    const [remoteStudents, remoteSimulados, remoteCorrections, remoteRedacoes, remoteCorrecoesRedacao] = await Promise.all([
                        listStudents(),
                        listSimulados(),
                        listCorrections(),
                        listRedacoes(),
                        listCorrecoesRedacao()
                    ]);
                    setStudents(prev => {
                        const map = new Map(prev.map(s => [s.id, s]));
                        remoteStudents.forEach(s => map.set(s.id, s));
                        return Array.from(map.values());
                    });
                    // Atualizar nome do usuário com base nos alunos remotos (listener)
                    {
                        const me = remoteStudents.find(s => s.id === sUser.id);
                        if (me) {
                            const candidate = (me.name || '').trim();
                            const isEmail = !!candidate && candidate.includes('@');
                            const isPlaceholder = !!candidate && ['usuário','aluno'].includes(candidate.toLowerCase());
                            if (candidate && !isEmail && !isPlaceholder) {
                                setUser(prev => prev ? { ...prev, name: candidate } : prev);
                            }
                        }
                    }
                    setSimulados(prev => {
                        const map = new Map(prev.map(s => [s.id, s]));
                        remoteSimulados.forEach(s => map.set(s.id, s));
                        return Array.from(map.values());
                    });
                    setCorrections(prev => {
                        const map = new Map(prev.map(c => [c.id, c]));
                        remoteCorrections.forEach(c => map.set(c.id, c));
                        return Array.from(map.values());
                    });
                    setRedacoes(prev => {
                        const map = new Map(prev.map(r => [r.id, r]));
                        remoteRedacoes.forEach(r => map.set(r.id, r));
                        return Array.from(map.values());
                    });
                    setCorrecoesRedacao(prev => {
                        const map = new Map(prev.map(c => [c.id, c]));
                        remoteCorrecoesRedacao.forEach(c => map.set(c.id, c));
                        return Array.from(map.values());
                    });
                } catch (e: any) {
                    console.warn('[Supabase] hydration error:', e?.message || String(e));
                    setToast({ message: `Erro ao carregar dados do Supabase: ${e?.message || 'Falha desconhecida'}`, type: 'error' });
                } finally {
                    setIsHydrating(false);
                }
            } else {
                if (!localAuth) setUser(null);
            }
        });

        // Cleanup to avoid multiple auth listeners after re-logins
        return () => {
            try {
                authListener?.subscription?.unsubscribe();
            } catch {}
        };
    }, [localAuth]);

    const showToast = (message: string, type: 'success' | 'error') => {
        setToast({ message, type });
    };
    
    // Role-based navigation guard
    const adminPages = new Set(['dashboard', 'students', 'simulados', 'corrigirRedacao', 'reports', 'enterScores']);
    const studentPages = new Set(['dashboard', 'results', 'myEssays']);
    const handleSetActivePage = (page: ActivePage) => {
        const pageName = typeof page === 'string' ? page : page.page;
        const role = user?.role;
        if (!role) {
            setActivePage('dashboard');
            return;
        }
        if (role === 'admin') {
            if (adminPages.has(pageName)) {
                setActivePage(page);
            } else {
                showToast('Acesso negado para esta página.', 'error');
                setActivePage('dashboard');
            }
            return;
        }
        if (role === 'student') {
            if (studentPages.has(pageName)) {
                setActivePage(page);
            } else {
                showToast('Acesso negado para esta página.', 'error');
                setActivePage('dashboard');
            }
            return;
        }
    };
    
    const handleLogin = (loggedInUser: User) => {
        // Não ativar localAuth para permitir sincronização via Supabase
        setLocalAuth(false);
        // Usar placeholder 'Aluno' até que o nome seja hidratado da tabela students
        setUser(prev => ({ ...prev, role: loggedInUser.role, id: loggedInUser.id, name: 'Aluno' }));
        setActivePage('dashboard'); 
    };

    const handleLogout = async () => {
        setLocalAuth(false);
        try {
            await signOut();
        } finally {
            setUser(null);
        }
    };

    const goToResetPassword = () => {
        setActivePage('resetPassword');
    };
    
    const renderAdminPage = () => {
        const pageName = typeof activePage === 'string' ? activePage : activePage.page;
        const pageProps = typeof activePage === 'object' ? activePage : {};

        switch (pageName) {
            case 'dashboard':
                return <DashboardPage students={students} simulados={simulados} corrections={corrections} setActivePage={setActivePage} />;
            case 'students':
                return <StudentsPage students={students} setStudents={setStudents} showToast={showToast} setActivePage={setActivePage} />;
            case 'simulados':
                return <SimuladosPage simulados={simulados} setSimulados={setSimulados} showToast={showToast} setActivePage={setActivePage} />;
            case 'corrigirRedacao':
                return <CorrigirRedacaoPage students={students} simulados={simulados} correcoesRedacao={correcoesRedacao} setCorrecoesRedacao={setCorrecoesRedacao} showToast={showToast} />;
            case 'enterScores':
                return <EnterScoresPage students={students} simulados={simulados} corrections={corrections} setCorrections={setCorrections} showToast={showToast} {...pageProps} />;
            case 'reports':
                return <ReportsPage students={students} simulados={simulados} corrections={corrections} setActivePage={setActivePage} {...pageProps} />;
            default:
                return <DashboardPage students={students} simulados={simulados} corrections={corrections} setActivePage={setActivePage} />;
        }
    };

    const renderStudentPage = () => {
        const pageName = typeof activePage === 'string' ? activePage : activePage.page;
        
        let student = students.find(s => s.id === user?.id);
        if (!student && user?.id && !isSupabaseConfigured) {
            // criar aluno automaticamente apenas quando Supabase NÃO está configurado
            const newStudent = { id: user.id, name: user.name || 'Aluno' };
            setStudents(prev => [...prev, newStudent]);
            student = newStudent;
        }
        if (!student) return <div>Aluno não encontrado.</div>;
        
        const studentCorrections = corrections.filter(c => c.studentId === user.id);
        const studentCorrecoesRedacao = correcoesRedacao.filter(c => c.studentId === user.id);

        switch (pageName) {
            case 'dashboard':
                return <StudentDashboardPage student={student} corrections={studentCorrections} simulados={simulados} />;
            case 'results':
                return <StudentResultsPage student={student} corrections={studentCorrections} simulados={simulados} />;
            case 'myEssays':
                 return <StudentEssaysPage student={student} correcoesRedacao={studentCorrecoesRedacao} simulados={simulados} />;
            default:
                return <StudentDashboardPage student={student} corrections={studentCorrections} simulados={simulados} />;
        }
    };

    const renderContent = () => {
        if (!user) {
            if (activePage === 'resetPassword') {
                return <ResetPasswordPage onLogin={handleLogin} showToast={showToast} />;
            }
            return <LoginPage students={students} onLogin={handleLogin} showToast={showToast} goToResetPassword={goToResetPassword} />;
        }
        if (user.role === 'admin') {
            return (
                 <AdminLayout
                    activePage={activePage}
                    setActivePage={handleSetActivePage}
                    onLogout={handleLogout}
                    user={user}
                >
                    {renderAdminPage()}
                </AdminLayout>
            );
        }
        if (user.role === 'student') {
            return (
                <StudentLayout
                    user={user}
                    activePage={activePage}
                    setActivePage={handleSetActivePage}
                    onLogout={handleLogout}
                >
                    {renderStudentPage()}
                </StudentLayout>
            );
        }
        return null;
    }

    return (
        <>
            {!isSupabaseConfigured && (
                <div className="bg-yellow-50 border-b border-yellow-200 text-yellow-800 p-3 text-sm flex items-center justify-center">
                    Supabase não está configurado neste ambiente. Funcionalidades de sincronização remota ficarão desativadas.
                </div>
            )}
            {renderContent()}
            {isHydrating && (
                <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-50">
                    <Spinner />
                </div>
            )}
            {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        </>
    );
}

export default App;
