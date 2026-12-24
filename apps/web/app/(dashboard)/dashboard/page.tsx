'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api-client';
import { StatCard } from '@/components/ui/StatCard';
import { TypeBadge } from '@/components/ui/Badge';

interface DashboardStats {
  totalDocuments: number;
  affectations: number;
  decharges: number;
  remplacements: number;
  waitingSignature: number;
  signed: number;
  archived: number;
  generatedToday: number;
  affectationsThisMonth: number;
  dechargesThisMonth: number;
  recentActivity: {
    id: string;
    reference: string;
    type: string;
    employeeName: string;
    items: string[];
    createdAt: string;
  }[];
}

const PERIODS = [
  { key: 'today', label: "Aujourd'hui" },
  { key: '7d', label: '7 jours' },
  { key: '30d', label: '30 jours' },
  { key: 'year', label: 'Cette année' },
];

function periodToRange(key: string): { from?: string } {
  const now = new Date();
  if (key === 'today') {
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    return { from: from.toISOString() };
  }
  if (key === '7d') {
    const from = new Date(now);
    from.setDate(from.getDate() - 7);
    return { from: from.toISOString() };
  }
  if (key === '30d') {
    const from = new Date(now);
    from.setDate(from.getDate() - 30);
    return { from: from.toISOString() };
  }
  if (key === 'year') {
    return { from: new Date(now.getFullYear(), 0, 1).toISOString() };
  }
  return {};
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [period, setPeriod] = useState('30d');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const range = periodToRange(period);
    const query = range.from ? `?from=${encodeURIComponent(range.from)}` : '';
    apiFetch<DashboardStats>(`/dashboard/stats${query}`)
      .then(setStats)
      .catch((err) => setError(err.message));
  }, [period]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
        <Link
          href="/operations/new"
          className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
        >
          + Nouvelle opération
        </Link>
      </div>

      <div className="mb-6 flex gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              period === p.key
                ? 'bg-brand-500 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {stats && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatCard label="Générés aujourd'hui" value={stats.generatedToday} />
            <StatCard label="En attente de signature" value={stats.waitingSignature} />
            <StatCard label="Signés" value={stats.signed} />
            <StatCard label="Archivés" value={stats.archived} />
          </div>
          <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            <StatCard label="Total documents" value={stats.totalDocuments} />
            <StatCard label="Affectations" value={stats.affectations} />
            <StatCard label="Décharges" value={stats.decharges} />
            <StatCard label="Remplacements" value={stats.remplacements} />
            <StatCard label="Affectations ce mois" value={stats.affectationsThisMonth} />
            <StatCard label="Décharges ce mois" value={stats.dechargesThisMonth} />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Activité récente</h2>
            <ul className="divide-y divide-slate-100">
              {stats.recentActivity.map((activity) => (
                <li key={activity.id} className="flex items-center justify-between py-3 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-400">
                      {new Date(activity.createdAt).toLocaleString('fr-FR')}
                    </span>
                    <TypeBadge type={activity.type} />
                    <span className="font-medium text-slate-800">{activity.employeeName}</span>
                    <span className="text-slate-500">{activity.items.join(', ')}</span>
                  </div>
                  <Link href={`/documents/${activity.id}`} className="text-brand-600 hover:underline">
                    Voir
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
