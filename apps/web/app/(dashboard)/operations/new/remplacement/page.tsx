'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api-client';
import {
  EmployeeFields,
  EMPTY_EMPLOYEE,
  EmployeeFormData,
  employeeToPayload,
  isEmployeeValid,
} from '@/components/wizard/EmployeeFields';
import { MATERIAL_TYPES, REPLACEMENT_REASONS } from '@/lib/material-types';

interface MaterialSide {
  jiraAssetId?: string;
  materialType: string;
  brand: string;
  model: string;
  assetTag: string;
  serialNumber: string;
}

interface JiraAssetOption {
  jiraAssetId: string;
  assetType: string;
  assetName: string;
  brand?: string;
  model: string;
  assetTag?: string;
  serialNumber: string;
}

interface ReplacementPair {
  id: string;
  previous: MaterialSide;
  replacement: MaterialSide;
  comment: string;
}

function emptySide(): MaterialSide {
  return { materialType: MATERIAL_TYPES[0], brand: '', model: '', assetTag: '', serialNumber: '' };
}

function emptyPair(): ReplacementPair {
  return {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    previous: emptySide(),
    replacement: emptySide(),
    comment: '',
  };
}

function isPairValid(pair: ReplacementPair): boolean {
  return (
    pair.previous.serialNumber.trim().length > 0 && pair.replacement.serialNumber.trim().length > 0
  );
}

const STEPS = ['Utilisateur', 'Ancien / Nouveau matériel', 'Prévisualisation', 'Confirmation'];

function SideFields({
  label,
  value,
  onChange,
}: {
  label: string;
  value: MaterialSide;
  onChange: (value: MaterialSide) => void;
}) {
  const [query, setQuery] = useState('');
  const [assets, setAssets] = useState<JiraAssetOption[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  function set<K extends keyof MaterialSide>(key: K, fieldValue: string) {
    onChange({ ...value, [key]: fieldValue, jiraAssetId: undefined });
  }

  async function searchAssets(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);
    try {
      setAssets(
        await apiFetch<JiraAssetOption[]>(
          `/employees/assets/search?q=${encodeURIComponent(query.trim())}`,
        ),
      );
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Recherche Jira Assets impossible.');
    }
  }

  function selectAsset(asset: JiraAssetOption) {
    onChange({
      jiraAssetId: asset.jiraAssetId,
      materialType: asset.assetType,
      brand: asset.brand ?? '',
      model: asset.model,
      assetTag: asset.assetTag ?? '',
      serialNumber: asset.serialNumber,
    });
    setAssets([]);
    setQuery('');
  }
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase text-slate-500">{label}</div>
      <form onSubmit={searchAssets} className="mb-2 flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher dans Jira Assets"
          className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
        />
        <button
          type="submit"
          disabled={query.trim().length < 2}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-xs disabled:opacity-50"
        >
          Rechercher
        </button>
      </form>
      {searchError && <p className="mb-2 text-xs text-red-600">{searchError}</p>}
      {assets.length > 0 && (
        <ul className="mb-2 divide-y divide-slate-200 rounded border border-slate-200">
          {assets.map((asset) => (
            <li key={asset.jiraAssetId}>
              <button
                type="button"
                onClick={() => selectAsset(asset)}
                className="w-full px-2 py-1.5 text-left text-xs hover:bg-slate-50"
              >
                {asset.assetName} · SN {asset.serialNumber}
              </button>
            </li>
          ))}
        </ul>
      )}
      {value.jiraAssetId && (
        <p className="mb-2 text-xs text-emerald-700">Référence Jira : {value.jiraAssetId}</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <select
          value={value.materialType}
          onChange={(e) => set('materialType', e.target.value)}
          className="col-span-2 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        >
          {MATERIAL_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <input
          placeholder="Marque"
          value={value.brand}
          onChange={(e) => set('brand', e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          placeholder="Modèle"
          value={value.model}
          onChange={(e) => set('model', e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          placeholder="Asset Tag"
          value={value.assetTag}
          onChange={(e) => set('assetTag', e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          placeholder="Numéro de série *"
          value={value.serialNumber}
          onChange={(e) => set('serialNumber', e.target.value)}
          required
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
      </div>
    </div>
  );
}

export default function RemplacementWizardPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);

  const [employee, setEmployee] = useState<EmployeeFormData>(EMPTY_EMPLOYEE);
  const [pairs, setPairs] = useState<ReplacementPair[]>([emptyPair()]);
  const [operationDate, setOperationDate] = useState(new Date().toISOString().slice(0, 10));
  const [replacementReason, setReplacementReason] = useState<string>(REPLACEMENT_REASONS[0].value);
  const [comments, setComments] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdReference, setCreatedReference] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
  );

  const validPairs = pairs.filter(isPairValid);

  function updatePair(id: string, patch: Partial<ReplacementPair>) {
    setPairs((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }
  function removePair(id: string) {
    setPairs((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleConfirm() {
    setSubmitting(true);
    setError(null);
    try {
      const result = await apiFetch<{ id: string; reference: string }>('/documents/remplacement', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          employee: employeeToPayload(employee),
          operationDate,
          replacementReason,
          comments: comments || undefined,
          items: validPairs.map((pair) => ({
            previous: {
              jiraAssetId: pair.previous.jiraAssetId,
              materialType: pair.previous.materialType,
              brand: pair.previous.brand || undefined,
              model: pair.previous.model || undefined,
              assetTag: pair.previous.assetTag || undefined,
              serialNumber: pair.previous.serialNumber,
            },
            replacement: {
              jiraAssetId: pair.replacement.jiraAssetId,
              materialType: pair.replacement.materialType,
              brand: pair.replacement.brand || undefined,
              model: pair.replacement.model || undefined,
              assetTag: pair.replacement.assetTag || undefined,
              serialNumber: pair.replacement.serialNumber,
            },
            comment: pair.comment || undefined,
          })),
        }),
      });
      setCreatedReference(result.reference);
      setCreatedId(result.id);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl">
      <h1 className="mb-2 text-xl font-semibold text-slate-900">Nouveau remplacement</h1>
      <div className="mb-6 flex gap-2 text-xs">
        {STEPS.map((label, idx) => (
          <span
            key={label}
            className={`rounded-full px-3 py-1 ${
              idx === step ? 'bg-brand-500 text-white' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {idx + 1}. {label}
          </span>
        ))}
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {step === 0 && (
        <div>
          <EmployeeFields value={employee} onChange={setEmployee} />
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Date</label>
              <input
                type="date"
                value={operationDate}
                onChange={(e) => setOperationDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Motif du remplacement
              </label>
              <select
                value={replacementReason}
                onChange={(e) => setReplacementReason(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {REPLACEMENT_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-6 flex justify-end">
            <button
              onClick={() => setStep(1)}
              disabled={!isEmployeeValid(employee)}
              className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              Continuer
            </button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-700">Ancien / Nouveau matériel</h3>
            <button
              type="button"
              onClick={() => setPairs((prev) => [...prev, emptyPair()])}
              className="rounded-md border border-brand-500 px-3 py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-50"
            >
              + Ajouter une paire
            </button>
          </div>
          <div className="space-y-4">
            {pairs.map((pair, idx) => (
              <div key={pair.id} className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">Remplacement {idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => removePair(pair.id)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Supprimer
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <SideFields
                    label="Ancien"
                    value={pair.previous}
                    onChange={(v) => updatePair(pair.id, { previous: v })}
                  />
                  <SideFields
                    label="Nouveau"
                    value={pair.replacement}
                    onChange={(v) => updatePair(pair.id, { replacement: v })}
                  />
                </div>
                <div className="mt-3">
                  <input
                    placeholder="Commentaire (optionnel)"
                    value={pair.comment}
                    onChange={(e) => updatePair(pair.id, { comment: e.target.value })}
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Commentaires généraux (optionnel)
            </label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={3}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="mt-6 flex justify-between">
            <button onClick={() => setStep(0)} className="text-sm text-slate-500 hover:underline">
              Retour
            </button>
            <button
              onClick={() => setStep(2)}
              disabled={validPairs.length === 0}
              className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              Continuer
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <div className="mb-4 rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-bold uppercase text-brand-700">
              Fiche de remplacement
            </h2>
            <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
              <div>
                <span className="text-slate-500">Utilisateur</span>
                <div className="font-medium">
                  {employee.lastName.toUpperCase()} {employee.firstName}
                </div>
              </div>
              <div>
                <span className="text-slate-500">Date</span>
                <div className="font-medium">{operationDate}</div>
              </div>
              <div>
                <span className="text-slate-500">Motif</span>
                <div className="font-medium">
                  {REPLACEMENT_REASONS.find((r) => r.value === replacementReason)?.label}
                </div>
              </div>
            </div>
            <hr className="mb-4 border-slate-200" />
            <ul className="space-y-2 text-sm">
              {validPairs.map((pair) => (
                <li key={pair.id} className="rounded border border-slate-100 bg-slate-50 p-2">
                  <div>
                    <strong>Ancien :</strong> {pair.previous.materialType} {pair.previous.brand}{' '}
                    {pair.previous.model} — SN {pair.previous.serialNumber}
                  </div>
                  <div>
                    <strong>Nouveau :</strong> {pair.replacement.materialType} {pair.replacement.brand}{' '}
                    {pair.replacement.model} — SN {pair.replacement.serialNumber}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex justify-between">
            <button onClick={() => setStep(1)} className="text-sm text-slate-500 hover:underline">
              Retour / Modifier
            </button>
            <button
              onClick={handleConfirm}
              disabled={submitting}
              className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {submitting ? 'Génération...' : 'Générer le document'}
            </button>
          </div>
        </div>
      )}

      {step === 3 && createdReference && createdId && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-6 text-center">
          <p className="mb-2 text-sm text-emerald-700">✓ Document généré</p>
          <p className="mb-4 text-lg font-semibold text-emerald-800">{createdReference}</p>
          <button
            onClick={() => router.push(`/documents/${createdId}`)}
            className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
          >
            Ouvrir le document
          </button>
        </div>
      )}
    </div>
  );
}
