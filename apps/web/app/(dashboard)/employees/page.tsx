'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api-client';

interface DirectoryEmployee {
  externalId: string;
  fullName: string;
  email: string;
  employeeNumber?: string;
  department?: string;
}

export default function EmployeesPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DirectoryEmployee[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DirectoryEmployee[]>(`/employees?q=${encodeURIComponent(query)}`);
      setResults(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de recherche.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="mb-6 text-xl font-semibold text-slate-900">Employés</h1>

      <form onSubmit={handleSearch} className="mb-6 flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nom, prénom, email ou matricule..."
          className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
        >
          Rechercher
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading && <p className="text-sm text-slate-500">Recherche en cours...</p>}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2">Nom</th>
              <th className="px-4 py-2">Email</th>
              <th className="px-4 py-2">Matricule</th>
              <th className="px-4 py-2">Département</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {results.map((emp) => (
              <tr key={emp.externalId}>
                <td className="px-4 py-2 font-medium text-slate-800">{emp.fullName}</td>
                <td className="px-4 py-2 text-slate-600">{emp.email}</td>
                <td className="px-4 py-2 text-slate-600">{emp.employeeNumber ?? '-'}</td>
                <td className="px-4 py-2 text-slate-600">{emp.department ?? '-'}</td>
                <td className="px-4 py-2 text-right">
                  <Link
                    href={`/employees/${emp.externalId}`}
                    className="text-brand-600 hover:underline"
                  >
                    Voir la fiche
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
