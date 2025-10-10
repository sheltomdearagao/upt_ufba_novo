import React from 'react';
import { HomeIcon, UsersIcon, FileTextIcon, UploadCloudIcon, EditIcon, LogOutIcon, BarChartIcon } from './Icons';

interface AdminLayoutProps {
  children: React.ReactNode;
  activePage: string | { page: string; [key: string]: any };
  setActivePage: (page: string | { page: string; [key: string]: any }) => void;
  onLogout: () => void;
  user?: { name?: string; role?: 'admin' | 'student' };
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children, activePage, setActivePage, onLogout, user }) => {
  const isActive = (page: string) => (typeof activePage === 'string' ? activePage === page : activePage?.page === page);

  const NavItem: React.FC<{ page: string; label: string; icon: React.ReactNode }> = ({ page, label, icon }) => (
    <button
      onClick={() => setActivePage(page)}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors text-left ${
        isActive(page)
          ? 'bg-blue-600 text-white shadow-sm'
          : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
      }`}
    >
      <span className="w-5 h-5">{icon}</span>
      <span className="text-sm font-medium">{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-gray-900/80 backdrop-blur border-b border-gray-200 dark:border-gray-800">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <UploadCloudIcon className="w-6 h-6 text-blue-600" />
            <span className="font-semibold">UPT UFBA</span>
          </div>
          <div className="flex items-center gap-3">
            {user?.name && <span className="text-sm text-gray-600 dark:text-gray-300">{user.name}</span>}
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-2 text-sm px-3 py-1.5 rounded-md bg-red-600 text-white hover:bg-red-700"
            >
              <LogOutIcon className="w-4 h-4" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6">
        <aside className="md:sticky md:top-20 space-y-2">
          <NavItem page="dashboard" label="Início" icon={<HomeIcon />} />
          <NavItem page="students" label="Alunos" icon={<UsersIcon />} />
          <NavItem page="simulados" label="Provas Objetivas" icon={<FileTextIcon />} />
          <NavItem page="corrigirRedacao" label="Corrigir Redações" icon={<EditIcon />} />
          <NavItem page="enterScores" label="Lançar Notas" icon={<UploadCloudIcon />} />
          <NavItem page="reports" label="Relatórios" icon={<BarChartIcon />} />
        </aside>

        <main className="bg-white dark:bg-gray-800 rounded-xl shadow p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
};
