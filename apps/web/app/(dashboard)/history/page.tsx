'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api-client';
import { StatusBadge, TypeBadge } from '@/components/ui/Badge';

interface HistoryEntry {
  id: string;
  fromStatus?: string;
  toStatus: string;
  changedAt: string;
  changedBy: { displayName: string };
  note?: string;
  document: {
    id: string;
    reference: string;
    type: string;
    employeeNameSnapshot: string;
  };
}

export default function HistoryPage() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<HistoryEntry[]>('/documents/history')
      .then(setEntries)
      .catch((err) => setError(err instanceof Error ? err.message : 'Erreur de chargement.'));
  }, []);

  return (
    <div>
      <h1 className="mb-2 text-xl font-semibold text-slate-900">Historique opérationnel</h1>
      <p className="mb-6 text-sm text-slate-500">
        Les 200 derniers changements de statut, avec le dossier, l’acteur et le motif éventuel.
      </p>
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {!error && entries.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">
          Aucun changement de statut à afficher.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Collaborateur</th>
                <th className="px-4 py-3">Transition</th>
                <th className="px-4 py-3">Acteur / motif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {new Date(entry.changedAt).toLocaleString('fr-FR')}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/documents/${entry.document.id}`}
                      className="font-medium text-brand-700 hover:underline"
                    >
                      {entry.document.reference}
                    </Link>
                    <div className="mt-1"><TypeBadge type={entry.document.type} /></div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{entry.document.employeeNameSnapshot}</td>
                  <td className="px-4 py-3">
                    {entry.fromStatus ? <StatusBadge status={entry.fromStatus} /> : 'Création'}
                    {' → '}
                    <StatusBadge status={entry.toStatus} />
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {entry.changedBy.displayName}
                    {entry.note ? ` — ${entry.note}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
