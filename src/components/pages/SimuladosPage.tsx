import React, { useState } from 'react';
import { Card } from '../common/Card';
import { Modal } from '../common/Modal';
import { Simulado } from '../../types';
import { FileTextIcon, PlusCircleIcon, Trash2Icon, EditIcon, UploadCloudIcon } from '../Icons';
import { isSupabaseConfigured, upsertSimulado, deleteSimuladoById } from '../../services/supabaseClient';

interface SimuladosPageProps {
  simulados: Simulado[];
  setSimulados: React.Dispatch<React.SetStateAction<Simulado[]>>;
  showToast: (message: string, type: 'success' | 'error') => void;
  setActivePage: (page: string | { page: string; [key: string]: any }) => void;
}

export const SimuladosPage: React.FC<SimuladosPageProps> = ({ simulados, setSimulados, showToast, setActivePage }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [simuladoName, setSimuladoName] = useState('');
  const [editingSimulado, setEditingSimulado] = useState<Simulado | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const openCreate = () => { setEditingSimulado(null); setSimuladoName(''); setIsModalOpen(true); };
  const openEdit = (s: Simulado) => { setEditingSimulado(s); setSimuladoName(s.name); setIsModalOpen(true); };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const id = editingSimulado?.id || (crypto?.randomUUID ? crypto.randomUUID() : new Date().toISOString());
      const simulado: Simulado = { id, name: simuladoName };
      const updated = editingSimulado ? simulados.map(s => s.id === editingSimulado.id ? simulado : s) : [...simulados, simulado];
      setSimulados(updated);
      if (isSupabaseConfigured) await upsertSimulado(simulado);
      showToast('Prova salva com sucesso.', 'success');
      setIsModalOpen(false);
    } catch (e: any) {
      showToast(e?.message || 'Falha ao salvar prova', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      setSimulados(simulados.filter(s => s.id !== id));
      if (isSupabaseConfigured) await deleteSimuladoById(id);
      showToast('Prova removida.', 'success');
    } catch (e: any) {
      showToast(e?.message || 'Falha ao remover prova', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="p-4">
      <Card title="Gerenciar Provas Objetivas" icon="FileTextIcon">
        <div className="flex justify-between items-center mb-4">
          <button onClick={openCreate} className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-3 py-2 rounded-md">
            <PlusCircleIcon className="w-4 h-4" />
            Nova Prova
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Nome</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">ID</th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
              {simulados.map(s => (
                <tr key={s.id} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                  <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">{s.name}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">{s.id}</td>
                  <td className="px-4 py-2 whitespace-nowrap flex gap-2">
                    <button onClick={() => openEdit(s)} className="inline-flex items-center gap-1 px-2 py-1 text-sm bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-md">
                      <EditIcon className="w-4 h-4" /> Editar
                    </button>
                    <button onClick={() => setActivePage({ page: 'enterScores', simuladoId: s.id })} className="inline-flex items-center gap-1 px-2 py-1 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-md">
                      <UploadCloudIcon className="w-4 h-4" /> Lançar Notas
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
-        <Modal title={editingSimulado ? 'Editar Prova' : 'Nova Prova'} onClose={() => setIsModalOpen(false)}>
+        <Modal isOpen={isModalOpen} title={editingSimulado ? 'Editar Prova' : 'Nova Prova'} onClose={() => setIsModalOpen(false)}>
           <div className="space-y-4">
             <label className="block text-sm font-medium">Nome da prova</label>
             <input
               type="text"
               value={simuladoName}
               onChange={(e) => setSimuladoName(e.target.value)}
               className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
               placeholder="Ex.: Simulado 01"
             />
             <div className="flex justify-end gap-2">
               <button onClick={() => setIsModalOpen(false)} className="px-3 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-md">Cancelar</button>
               <button onClick={handleSave} disabled={isSaving || !simuladoName.trim()} className="px-3 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-md disabled:opacity-60">
                 {isSaving ? 'Salvando…' : 'Salvar'}
               </button>
             </div>
           </div>
         </Modal>
      )}
    </div>
  );
};
