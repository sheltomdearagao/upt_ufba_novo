import React, { useState, useMemo } from 'react';
import { Card } from '../common/Card';
import { Student, Simulado, Correction } from '../../types';
import { SCORE_AREAS, OBJECTIVE_SCORE_AREAS } from '../../constants';
import { isSupabaseConfigured, upsertCorrectionsBulk } from '../../services/supabaseClient';

type ScoresState = Record<string, Partial<Correction['scores']>>;

export const EnterScoresPage: React.FC<{
  students: Student[];
  simulados: Simulado[];
  corrections: Correction[];
  setCorrections: React.Dispatch<React.SetStateAction<Correction[]>>;
  showToast: (message: string, type: 'success' | 'error') => void;
  simuladoId: string;
}> = ({ students, simulados, corrections, setCorrections, showToast, simuladoId }) => {
  
  const simulado = useMemo(() => simulados.find(s => s.id === simuladoId), [simulados, simuladoId]);

  const initialScores = useMemo(() => {
    const scores: ScoresState = {};
    students.forEach(student => {
      const existingCorrection = corrections.find(c => c.studentId === student.id && c.simuladoId === simuladoId);
      scores[student.id] = existingCorrection ? existingCorrection.scores : {};
    });
    return scores;
  }, [students, corrections, simuladoId]);

  const [scores, setScores] = useState<ScoresState>(initialScores);
  const [isSaving, setIsSaving] = useState(false);

  const handleScoreChange = (studentId: string, areaId: keyof Correction['scores'], value: string) => {
    const num = value === '' ? undefined : Number(value);
    setScores(prev => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [areaId]: num,
      },
    }));
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    let changesMade = false;
    let savedCount = 0;
    let incompleteCount = 0;

    const updatedCorrections: Correction[] = [...corrections];

    students.forEach((student) => {
      const studentScores = scores[student.id] || {};

      // Calculate averages
      const objectiveScores = OBJECTIVE_SCORE_AREAS.map(area => studentScores[area.id] ?? null).filter(v => v !== null) as number[];
      const allScores = SCORE_AREAS.map(area => studentScores[area.id] ?? null).filter(v => v !== null) as number[];

      if (objectiveScores.length === OBJECTIVE_SCORE_AREAS.length && allScores.length === SCORE_AREAS.length) {
        const objectiveAverage = objectiveScores.reduce((sum, val) => sum + val, 0) / OBJECTIVE_SCORE_AREAS.length;
        const generalAverage = allScores.reduce((sum, val) => sum + val, 0) / SCORE_AREAS.length;

        const existingIndex = updatedCorrections.findIndex(c => c.studentId === student.id && c.simuladoId === simuladoId);
        const newCorrection: Correction = {
          id: existingIndex > -1 ? updatedCorrections[existingIndex].id : (crypto?.randomUUID ? crypto.randomUUID() : new Date().toISOString()),
          studentId: student.id,
          simuladoId,
          submittedAt: new Date().toISOString(),
          scores: {
            linguagens: studentScores.linguagens as number,
            matematica: studentScores.matematica as number,
            humanas: studentScores.humanas as number,
            naturais: studentScores.naturais as number,
            redacao: studentScores.redacao as number,
          },
          objectiveAverage: parseFloat(objectiveAverage.toFixed(2)),
          generalAverage: parseFloat(generalAverage.toFixed(2)),
        };

        if (existingIndex > -1) {
          updatedCorrections[existingIndex] = newCorrection;
        } else {
          updatedCorrections.push(newCorrection);
        }
        savedCount++;
        changesMade = true;
      } else {
        incompleteCount++;
      }
    });
    
    try {
      if (changesMade) {
        setCorrections(updatedCorrections);
        if (isSupabaseConfigured) {
          await upsertCorrectionsBulk(updatedCorrections.filter(c => c.simuladoId === simuladoId));
        }
        const msg = `Notas salvas: ${savedCount} aluno(s).` + (incompleteCount ? ` ${incompleteCount} aluno(s) com notas incompletas não foram salvos.` : '');
        showToast(msg, 'success');
      } else {
        showToast('Nenhuma nota completa para salvar.', 'error');
      }
    } catch (e: any) {
      showToast(`Erro ao salvar notas: ${e?.message || 'Falha desconhecida'}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-4">
      <Card title={`Lançar Notas${simulado ? ` — ${simulado.name}` : ''}`} icon="UploadCloudIcon">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Aluno</th>
                {SCORE_AREAS.map((area) => (
                  <th key={area.id} className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">{area.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
              {students.map((student) => (
                <tr key={student.id} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                  <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">
                    {student.name}
                  </td>
                  {SCORE_AREAS.map((area) => (
                    <td key={area.id} className="px-4 py-2 whitespace-nowrap">
                      <input
                        type="number"
                        min="0"
                        max="1000"
                        step="1"
                        inputMode="numeric"
                        value={scores[student.id]?.[area.id] ?? ''}
                        onChange={(e) => handleScoreChange(student.id, area.id, e.target.value)}
                        className="w-24 px-3 py-1.5 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white placeholder-gray-400"
                        placeholder="0-1000"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 flex justify-end">
            <button
                onClick={handleSave}
                disabled={isSaving}
                className={`inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-6 rounded-lg transition duration-200 disabled:opacity-60 disabled:cursor-not-allowed`}
            >
                {isSaving && (
                  <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
                  </svg>
                )}
                {isSaving ? 'Salvando…' : 'Salvar Alterações'}
            </button>
        </div>
      </Card>
    </div>
  );
};
