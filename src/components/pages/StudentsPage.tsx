import React, { useState } from 'react';
import { Card } from '../common/Card';
import { Modal } from '../common/Modal';
import { Student } from '../../types';
import { UsersIcon, PlusCircleIcon, Trash2Icon, EditIcon } from '../Icons';
import { isSupabaseConfigured, upsertStudent, deleteStudentById, listStudents } from '../../services/supabaseClient';

interface StudentsPageProps {
  students: Student[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  showToast: (message: string, type: 'success' | 'error') => void;
  setActivePage: (page: string | { page: string; [key: string]: any }) => void;
}

export const StudentsPage: React.FC<StudentsPageProps> = ({ students, setStudents, showToast, setActivePage }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [studentName, setStudentName] = useState('');
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isReloading, setIsReloading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const openCreate = () => { setEditingStudent(null); setStudentName(''); setIsModalOpen(true); };
  const openEdit = (s: Student) => { setEditingStudent(s); setStudentName(s.name); setIsModalOpen(true); };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const id = editingStudent?.id || (crypto?.randomUUID ? crypto.randomUUID() : new Date().toISOString());
      const student: Student = { id, name: studentName };
      const updated = editingStudent ? students.map(s => s.id === editingStudent.id ? student : s) : [...students, student];
      setStudents(updated);
      if (isSupabaseConfigured) await upsertStudent(student);
      showToast('Aluno salvo com sucesso.', 'success');
      setIsModalOpen(false);
    } catch (e: any) {
      showToast(e?.message || 'Falha ao salvar aluno', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      setStudents(students.filter(s => s.id !== id));
      if (isSupabaseConfigured) await deleteStudentById(id);
      showToast('Aluno removido.', 'success');
    } catch (e: any) {
      showToast(e?.message || 'Falha ao remover aluno', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const reloadFromServer = async () => {
    if (isReloading) return;
    setIsReloading(true);
    try {
      if (isSupabaseConfigured) {
        const list = await listStudents();
        setStudents(list);
        showToast('Lista atualizada do Supabase.', 'success');
      }
    } catch (e: any) {
      showToast(e?.message || 'Falha ao recarregar alunos', 'error');
    } finally {
      setIsReloading(false);
    }
  };

  return (
    <div className="p-4">
      <Card title="Gerenciar Alunos" icon="UsersIcon">
        <div className="flex justify-between items-center mb-4">
          <button onClick={openCreate} className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-3 py-2 rounded-md">
            <PlusCircleIcon className="w-4 h-4" />
            Novo Aluno
          </button>
          <button onClick={reloadFromServer} disabled={isReloading} className="inline-flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100 text-sm font-medium px-3 py-2 rounded-md disabled:opacity-60">
            {isReloading && <span className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full" />}
            Recarregar
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Nome</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
              {students.map(s => (
                <tr key={s.id} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                  <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">{s.name}</td>
                  <td className="px-4 py-2 whitespace-nowrap flex gap-2">
                    <button onClick={() => openEdit(s)} className="inline-flex items-center gap-1 px-2 py-1 text-sm bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-md">
                      <EditIcon className="w-4 h-4" /> Editar
                    </button>
                    <button onClick={() => handleDelete(s.id)} disabled={deletingId === s.id} className="inline-flex items-center gap-1 px-2 py-1 text-sm bg-red-600 hover:bg-red-700 text-white rounded-md disabled:opacity-60">
                      <Trash2Icon className="w-4 h-4" /> Remover
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {isModalOpen && (
-        <Modal title={editingStudent ? 'Editar Aluno' : 'Novo Aluno'} onClose={() => setIsModalOpen(false)}>
+        <Modal isOpen={isModalOpen} title={editingStudent ? 'Editar Aluno' : 'Novo Aluno'} onClose={() => setIsModalOpen(false)}>
          <div className="space-y-4">
            <label className="block text-sm font-medium">Nome do aluno</label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              placeholder="Ex.: João Silva"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setIsModalOpen(false)} className="px-3 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md">Cancelar</button>
              <button onClick={handleSave} disabled={isSaving || !studentName.trim()} className="px-3 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-md disabled:opacity-60">
                {isSaving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
