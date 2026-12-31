'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/api-client';
import { MATERIAL_TYPES, RETURN_CONDITIONS } from '@/lib/material-types';

export interface MaterialLine {
  id: string;
  jiraAssetId?: string;
  materialType: string;
  brand: string;
  model: string;
  assetTag: string;
  serialNumber: string;
  comment: string;
  // Uniquement utilisé quand showReturnCondition=true (Décharge/Offboarding)
  returnCondition: string;
  returnDisposition: string;
  exceptionReason: string;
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

export function createEmptyMaterialLine(): MaterialLine {
  return {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    materialType: MATERIAL_TYPES[0],
    brand: '',
    model: '',
    assetTag: '',
    serialNumber: '',
    comment: '',
    returnCondition: 'BON_ETAT',
    returnDisposition: 'RETURNED',
    exceptionReason: '',
  };
}

export function isMaterialLineValid(line: MaterialLine): boolean {
  return line.materialType.trim().length > 0 && line.serialNumber.trim().length > 0;
}

/**
 * Section "Matériels" dynamique et répétable, commune aux wizards
 * Affectation, Décharge/Offboarding, et aux deux côtés (ancien/nouveau) du
 * wizard Remplacement.
 */
export function MaterialLineEditor({
  lines,
  onChange,
  showReturnCondition = false,
  title = 'Matériels',
}: {
  lines: MaterialLine[];
  onChange: (lines: MaterialLine[]) => void;
  showReturnCondition?: boolean;
  title?: string;
}) {
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, JiraAssetOption[]>>({});
  const [searching, setSearching] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  function updateLine(id: string, patch: Partial<MaterialLine>) {
    const assetFields = ['materialType', 'brand', 'model', 'assetTag', 'serialNumber'];
    const editsAssetIdentity =
      Object.keys(patch).some((key) => assetFields.includes(key)) && !('jiraAssetId' in patch);
    onChange(
      lines.map((line) =>
        line.id === id
          ? { ...line, ...patch, ...(editsAssetIdentity ? { jiraAssetId: undefined } : {}) }
          : line,
      ),
    );
  }

  async function searchAssets(lineId: string) {
    const query = queries[lineId]?.trim() ?? '';
    if (query.length < 2) return;
    setSearching((current) => ({ ...current, [lineId]: true }));
    setErrors((current) => ({ ...current, [lineId]: '' }));
    try {
      const matches = await apiFetch<JiraAssetOption[]>(
        `/employees/assets/search?q=${encodeURIComponent(query)}`,
      );
      setResults((current) => ({ ...current, [lineId]: matches }));
    } catch (err) {
      setErrors((current) => ({
        ...current,
        [lineId]: err instanceof Error ? err.message : 'Recherche Jira Assets impossible.',
      }));
    } finally {
      setSearching((current) => ({ ...current, [lineId]: false }));
    }
  }

  function selectAsset(lineId: string, asset: JiraAssetOption) {
    updateLine(lineId, {
      jiraAssetId: asset.jiraAssetId,
      materialType: asset.assetType,
      brand: asset.brand ?? '',
      model: asset.model,
      assetTag: asset.assetTag ?? '',
      serialNumber: asset.serialNumber,
    });
    setResults((current) => ({ ...current, [lineId]: [] }));
    setQueries((current) => ({ ...current, [lineId]: '' }));
  }

  function removeLine(id: string) {
    onChange(lines.filter((line) => line.id !== id));
  }

  function addLine() {
    onChange([...lines, createEmptyMaterialLine()]);
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
        <button
          type="button"
          onClick={addLine}
          className="rounded-md border border-brand-500 px-3 py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-50"
        >
          + Ajouter un matériel
        </button>
      </div>

      {lines.length === 0 && (
        <p className="mb-3 text-sm text-slate-500">Aucun matériel ajouté pour le moment.</p>
      )}

      <div className="space-y-3">
        {lines.map((line, index) => (
          <div key={line.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400">Matériel {index + 1}</span>
              <button
                type="button"
                onClick={() => removeLine(line.id)}
                className="text-xs text-red-600 hover:underline"
              >
                Supprimer
              </button>
            </div>
            <div className="mb-3 rounded bg-slate-50 p-3">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Rechercher dans Jira Assets (source de référence du matériel)
              </label>
              <div className="flex gap-2">
                <input
                  value={queries[line.id] ?? ''}
                  onChange={(e) =>
                    setQueries((current) => ({ ...current, [line.id]: e.target.value }))
                  }
                  placeholder="Nom, modèle, série ou asset tag"
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => searchAssets(line.id)}
                  disabled={searching[line.id] || (queries[line.id]?.trim().length ?? 0) < 2}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                >
                  {searching[line.id] ? 'Recherche...' : 'Rechercher'}
                </button>
              </div>
              {errors[line.id] && <p className="mt-1 text-xs text-red-600">{errors[line.id]}</p>}
              {(results[line.id]?.length ?? 0) > 0 && (
                <ul className="mt-2 divide-y divide-slate-200 rounded border border-slate-200 bg-white">
                  {results[line.id].map((asset) => (
                    <li key={asset.jiraAssetId}>
                      <button
                        type="button"
                        onClick={() => selectAsset(line.id, asset)}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50"
                      >
                        {asset.assetName} · SN {asset.serialNumber} · {asset.assetTag ?? 'sans tag'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {line.jiraAssetId && (
                <p className="mt-1 text-xs text-emerald-700">Référence Jira : {line.jiraAssetId}</p>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Type matériel *
                </label>
                <select
                  value={line.materialType}
                  onChange={(e) => updateLine(line.id, { materialType: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                >
                  {MATERIAL_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Marque</label>
                <input
                  value={line.brand}
                  onChange={(e) => updateLine(line.id, { brand: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Modèle</label>
                <input
                  value={line.model}
                  onChange={(e) => updateLine(line.id, { model: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Asset Tag</label>
                <input
                  value={line.assetTag}
                  onChange={(e) => updateLine(line.id, { assetTag: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Numéro de série *
                </label>
                <input
                  value={line.serialNumber}
                  onChange={(e) => updateLine(line.id, { serialNumber: e.target.value })}
                  required
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
              {showReturnCondition && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Résultat *</label>
                    <select
                      value={line.returnDisposition}
                      onChange={(e) => updateLine(line.id, { returnDisposition: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                    >
                      <option value="RETURNED">Restitué</option>
                      <option value="NOT_RETURNED">Non restitué</option>
                    </select>
                  </div>
                  {line.returnDisposition === 'RETURNED' && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">État *</label>
                      <select
                        value={line.returnCondition}
                        onChange={(e) => updateLine(line.id, { returnCondition: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                      >
                        {RETURN_CONDITIONS.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {(line.returnDisposition === 'NOT_RETURNED' ||
                    ['EN_PANNE', 'ENDOMMAGE', 'PERDU'].includes(line.returnCondition)) && (
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Motif de l’exception *
                      </label>
                      <input
                        value={line.exceptionReason}
                        onChange={(e) => updateLine(line.id, { exceptionReason: e.target.value })}
                        required
                        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                      />
                    </div>
                  )}
                </>
              )}
              <div className={showReturnCondition ? 'md:col-span-1' : 'md:col-span-2'}>
                <label className="mb-1 block text-xs font-medium text-slate-600">Commentaire</label>
                <input
                  value={line.comment}
                  onChange={(e) => updateLine(line.id, { comment: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
