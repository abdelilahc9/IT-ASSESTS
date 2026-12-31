'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/api-client';

export interface EmployeeFormData {
  externalId?: string;
  lastName: string;
  firstName: string;
  employeeNumber: string;
  email: string;
  department: string;
  jobTitle: string;
  site: string;
}

interface DirectoryEmployee {
  externalId: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  email: string;
  employeeNumber?: string;
  department?: string;
  jobTitle?: string;
  site?: string;
}

export const EMPTY_EMPLOYEE: EmployeeFormData = {
  lastName: '',
  firstName: '',
  employeeNumber: '',
  email: '',
  department: '',
  jobTitle: '',
  site: '',
};

/** Sélecteur d'annuaire avec saisie manuelle de secours. */
export function EmployeeFields({
  value,
  onChange,
}: {
  value: EmployeeFormData;
  onChange: (value: EmployeeFormData) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DirectoryEmployee[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  function set<K extends keyof EmployeeFormData>(key: K, fieldValue: string) {
    onChange({ ...value, [key]: fieldValue });
  }

  async function searchEmployees(e: React.FormEvent) {
    e.preventDefault();
    setSearching(true);
    setSearchError(null);
    try {
      setResults(
        await apiFetch<DirectoryEmployee[]>(`/employees?q=${encodeURIComponent(query.trim())}`),
      );
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Recherche impossible.');
    } finally {
      setSearching(false);
    }
  }

  function selectEmployee(employee: DirectoryEmployee) {
    const [firstName = '', ...lastNameParts] = employee.fullName.split(' ');
    onChange({
      externalId: employee.externalId,
      firstName: employee.firstName ?? firstName,
      lastName: employee.lastName ?? lastNameParts.join(' '),
      employeeNumber: employee.employeeNumber ?? '',
      email: employee.email,
      department: employee.department ?? '',
      jobTitle: employee.jobTitle ?? '',
      site: employee.site ?? '',
    });
    setResults([]);
    setQuery('');
  }

  const isDirectoryRecord = Boolean(value.externalId);

  return (
    <div>
      <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <p className="mb-2 text-sm font-medium text-slate-700">
          Rechercher dans l’annuaire de référence (Entra ID en production)
        </p>
        <form onSubmit={searchEmployees} className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom, email ou matricule"
            minLength={2}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={searching || query.trim().length < 2}
            className="rounded-md bg-brand-500 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {searching ? 'Recherche...' : 'Rechercher'}
          </button>
        </form>
        {searchError && <p className="mt-2 text-xs text-red-600">{searchError}</p>}
        {results.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-200 rounded border border-slate-200 bg-white">
            {results.map((employee) => (
              <li key={employee.externalId}>
                <button
                  type="button"
                  onClick={() => selectEmployee(employee)}
                  className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                >
                  <span className="font-medium">{employee.fullName}</span>
                  <span className="ml-2 text-slate-500">
                    {employee.email} · {employee.employeeNumber ?? 'sans matricule'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!searchError && !searching && query.trim().length >= 2 && results.length === 0 && (
          <p className="mt-2 text-xs text-slate-500">Aucun résultat.</p>
        )}
      </div>
      {isDirectoryRecord && (
        <div className="mb-3 flex items-center justify-between rounded bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          Collaborateur sélectionné depuis l’annuaire.
          <button
            type="button"
            onClick={() => onChange({ ...value, externalId: undefined })}
            className="font-medium underline"
          >
            Modifier manuellement
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Nom *</label>
        <input
          value={value.lastName}
          onChange={(e) => set('lastName', e.target.value)}
          readOnly={isDirectoryRecord}
          required
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Prénom *</label>
        <input
          value={value.firstName}
          onChange={(e) => set('firstName', e.target.value)}
          readOnly={isDirectoryRecord}
          required
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Matricule</label>
        <input
          value={value.employeeNumber}
          onChange={(e) => set('employeeNumber', e.target.value)}
          readOnly={isDirectoryRecord}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
        <input
          type="email"
          value={value.email}
          onChange={(e) => set('email', e.target.value)}
          readOnly={isDirectoryRecord}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Département</label>
        <input
          value={value.department}
          onChange={(e) => set('department', e.target.value)}
          readOnly={isDirectoryRecord}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Fonction</label>
        <input
          value={value.jobTitle}
          onChange={(e) => set('jobTitle', e.target.value)}
          readOnly={isDirectoryRecord}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Site</label>
        <input
          value={value.site}
          onChange={(e) => set('site', e.target.value)}
          readOnly={isDirectoryRecord}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      </div>
    </div>
  );
}

export function employeeToPayload(value: EmployeeFormData) {
  return {
    externalId: value.externalId,
    lastName: value.lastName.trim(),
    firstName: value.firstName.trim(),
    employeeNumber: value.employeeNumber.trim() || undefined,
    email: value.email.trim() || undefined,
    department: value.department.trim() || undefined,
    jobTitle: value.jobTitle.trim() || undefined,
    site: value.site.trim() || undefined,
  };
}

export function isEmployeeValid(value: EmployeeFormData): boolean {
  return value.lastName.trim().length > 0 && value.firstName.trim().length > 0;
}
