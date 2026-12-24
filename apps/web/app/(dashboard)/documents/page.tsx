'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api-client';
import { StatusBadge, TypeBadge } from '@/components/ui/Badge';

interface DocumentSummary {
  id: string;
  reference: string;
  type: string;
  status: string;
  operationDate: string;
  employeeNameSnapshot: string;
  technicianNameSnapshot: string;
  isOffboarding?: boolean;
  items: { assetTypeSnapshot: string }[];
}

const TYPE_OPTIONS = [
  { value: '', label: 'Tous les types' },
  { value: 'AFFECTATION', label: 'Affectation' },
  { value: 'DECHARGE', label: 'Décharge' },
  { value: 'REMPLACEMENT', label: 'Remplacement' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'Tous les statuts' },
  { value: 'DRAFT', label: 'Brouillon' },
  { value: 'GENERATED', label: 'Généré' },
  { value: 'PRINTED', label: 'Imprimé' },
  { value: 'WAITING_SIGNATURE', label: 'En attente de signature' },
  { value: 'SIGNED', label: 'Signé' },
  { value: 'ARCHIVED', label: 'Archivé' },
  { value: 'CANCELLED', label: 'Annulé' },
];

/**
 * Archives documentaires : recherche globale (numéro, nom, prénom,
 * matricule, email, numéro de série, Asset Tag) + filtres Type / Statut /
 * Date / Technicien.
 */
export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [technician, setTechnician] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (type) params.set('type', type);
      if (status) params.set('status', status);
      if (technician) params.set('technician', technician);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiFetch<DocumentSummary[]>(`/documents${query}`);
      setDocuments(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function resetFilters() {
    setType('');
    setStatus('');
    setTechnician('');
    setDateFrom('');
    setDateTo('');
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Archives documentaires</h1>
        <Link
          href="/operations/new"
          className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
        >
          + Nouvelle opération
        </Link>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="mb-4 flex gap-2"
      >
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Numéro de document, nom, prénom, matricule, email, N° série, Asset Tag..."
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
        >
          Rechercher
        </button>
      </form>

      <div className="mb-6 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-5">
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        >
          {TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <input
          value={technician}
          onChange={(e) => setTechnician(e.target.value)}
          placeholder="Technicien"
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <div className="col-span-2 flex gap-2 md:col-span-5">
          <button
            onClick={load}
            type="button"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Appliquer les filtres
          </button>
          <button
            onClick={resetFilters}
            type="button"
            className="text-sm text-slate-500 hover:underline"
          >
            Réinitialiser
          </button>
        </div>
      </div>

      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      {loading && <p className="mb-3 text-sm text-slate-500">Chargement...</p>}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2">Numéro</th>
              <th className="px-4 py-2">Date</th>
              <th className="px-4 py-2">Utilisateur</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Matériel</th>
              <th className="px-4 py-2">Statut</th>
              <th className="px-4 py-2">Technicien</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {documents.map((doc) => (
              <tr key={doc.id}>
                <td className="px-4 py-2 font-medium text-slate-800">{doc.reference}</td>
                <td className="px-4 py-2 text-slate-600">
                  {new Date(doc.operationDate).toLocaleDateString('fr-FR')}
                </td>
                <td className="px-4 py-2 text-slate-600">{doc.employeeNameSnapshot}</td>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-1">
                    <TypeBadge type={doc.type} />
                    {doc.isOffboarding && (
                      <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
                        Offboarding
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-2 text-slate-600">
                  {doc.items.map((i) => i.assetTypeSnapshot).join(', ')}
                </td>
                <td className="px-4 py-2"><StatusBadge status={doc.status} /></td>
                <td className="px-4 py-2 text-slate-600">{doc.technicianNameSnapshot}</td>
                <td className="px-4 py-2 text-right">
                  <Link href={`/documents/${doc.id}`} className="text-brand-600 hover:underline">
                    Ouvrir
                  </Link>
                </td>
              </tr>
            ))}
            {documents.length === 0 && !loading && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-sm text-slate-500">
                  Aucun document ne correspond à cette recherche.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
