'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api-client';

interface WorkQueueAction {
  id: string;
  documentId: string;
  itemId?: string;
  reference: string;
  employeeName: string;
  action: 'RETRY_PDF' | 'SIGNATURE_FOLLOWUP' | 'VERIFY_AND_ARCHIVE' | 'APPROVE_EXCEPTION';
  label: string;
  itemName?: string;
  exceptionReason?: string | null;
  nextDueAt?: string;
  overdue: boolean;
}

const actionHint: Record<WorkQueueAction['action'], string> = {
  RETRY_PDF: 'Le brouillon doit être régénéré.',
  SIGNATURE_FOLLOWUP: 'Vérifier la réception de la signature et enregistrer les relances.',
  VERIFY_AND_ARCHIVE: 'Vérifier le scan reçu avant archivage.',
  APPROVE_EXCEPTION: 'Une exception de restitution attend la validation IT Manager.',
};

export default function WorkQueuePage() {
  const [actions, setActions] = useState<WorkQueueAction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setActions(await apiFetch<WorkQueueAction[]>('/documents/work-queue'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger la file.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function retryPdf(documentId: string) {
    setError(null);
    try {
      await apiFetch(`/documents/${documentId}/retry-pdf`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'La génération PDF a échoué.');
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">À traiter</h1>
          <p className="mt-1 text-sm text-slate-500">
            Générations à reprendre, signatures à suivre et exceptions à approuver.
          </p>
        </div>
        <button
          onClick={load}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700"
        >
          Actualiser
        </button>
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {loading ? (
        <p className="text-sm text-slate-500">Chargement...</p>
      ) : actions.length === 0 ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          Aucune action en attente.
        </p>
      ) : (
        <ul className="space-y-3">
          {actions.map((action) => (
            <li
              key={action.id}
              className={`rounded-lg border bg-white p-4 ${
                action.overdue ? 'border-red-300' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/documents/${action.documentId}`}
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      {action.reference}
                    </Link>
                    <span className="text-sm text-slate-600">{action.employeeName}</span>
                    {action.overdue && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                        En retard
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-800">{action.label}</p>
                  <p className="mt-1 text-xs text-slate-500">{actionHint[action.action]}</p>
                  {action.itemName && (
                    <p className="mt-1 text-xs text-slate-600">
                      {action.itemName}{action.exceptionReason ? ` — ${action.exceptionReason}` : ''}
                    </p>
                  )}
                  {action.nextDueAt && (
                    <p className="mt-1 text-xs text-slate-500">
                      Échéance : {new Date(action.nextDueAt).toLocaleDateString('fr-FR')}
                    </p>
                  )}
                </div>
                {action.action === 'RETRY_PDF' ? (
                  <button
                    onClick={() => retryPdf(action.documentId)}
                    className="rounded-md bg-amber-700 px-3 py-2 text-sm font-medium text-white"
                  >
                    Relancer le PDF
                  </button>
                ) : (
                  <Link
                    href={`/documents/${action.documentId}`}
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700"
                  >
                    Ouvrir le dossier
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
