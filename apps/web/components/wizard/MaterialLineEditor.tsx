'use client';

import { MATERIAL_TYPES, RETURN_CONDITIONS } from '@/lib/material-types';

export interface MaterialLine {
  id: string;
  materialType: string;
  brand: string;
  model: string;
  assetTag: string;
  serialNumber: string;
  comment: string;
  // Uniquement utilisé quand showReturnCondition=true (Décharge/Offboarding)
  returnCondition: string;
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
  function updateLine(id: string, patch: Partial<MaterialLine>) {
    onChange(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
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
