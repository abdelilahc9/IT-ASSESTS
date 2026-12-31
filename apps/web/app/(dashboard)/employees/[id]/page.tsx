'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api-client';
import { StatusBadge, TypeBadge } from '@/components/ui/Badge';

interface DirectoryEmployee {
  externalId: string;
  fullName: string;
  email: string;
  employeeNumber?: string;
  department?: string;
  jobTitle?: string;
}

interface JiraAsset {
  jiraAssetId: string;
  assetType: string;
  assetName: string;
  model: string;
  serialNumber: string;
}

interface DocumentSummary {
  id: string;
  reference: string;
  type: string;
  status: string;
  operationDate: string;
}

export default function EmployeeDetailPage({ params }: { params: { id: string } }) {
  const [employee, setEmployee] = useState<DirectoryEmployee | null>(null);
  const [assets, setAssets] = useState<JiraAsset[]>([]);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<DirectoryEmployee>(`/employees/${params.id}`),
      apiFetch<JiraAsset[]>(`/employees/${params.id}/assets`),
      apiFetch<DocumentSummary[]>(`/employees/${params.id}/documents`),
    ])
      .then(([emp, a, docs]) => {
        setEmployee(emp);
        setAssets(a);
        setDocuments(docs);
      })
      .catch((err) => setError(err.message));
  }, [params.id]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!employee) return <p className="text-sm text-slate-500">Chargement...</p>;

  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold text-slate-900">{employee.fullName}</h1>
      <p className="mb-6 text-sm text-slate-500">
        {employee.email} · {employee.employeeNumber ?? '-'} · {employee.department ?? '-'}
      </p>

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Équipements (Jira)</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => (
            <div key={asset.jiraAssetId} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium uppercase text-slate-400">{asset.assetType}</div>
              <div className="font-medium text-slate-800">{asset.model}</div>
              <div className="text-xs text-slate-500">Serial : {asset.serialNumber}</div>
            </div>
          ))}
          {assets.length === 0 && (
            <p className="text-sm text-slate-500">Aucun équipement affecté selon Jira.</p>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Documents</h2>
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Date</th>
                <th className="px-4 py-2">Type</th>
                <th className="px-4 py-2">Référence</th>
                <th className="px-4 py-2">Statut</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => (
                <tr key={doc.id}>
                  <td className="px-4 py-2 text-slate-600">
                    {new Date(doc.operationDate).toLocaleDateString('fr-FR')}
                  </td>
                  <td className="px-4 py-2"><TypeBadge type={doc.type} /></td>
                  <td className="px-4 py-2 font-medium text-slate-800">{doc.reference}</td>
                  <td className="px-4 py-2"><StatusBadge status={doc.status} /></td>
                  <td className="px-4 py-2 text-right">
                    <Link href={`/documents/${doc.id}`} className="text-brand-600 hover:underline">
                      Voir
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
