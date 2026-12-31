'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api-client';
import {
  EmployeeFields,
  EMPTY_EMPLOYEE,
  EmployeeFormData,
  employeeToPayload,
  isEmployeeValid,
} from '@/components/wizard/EmployeeFields';
import {
  MaterialLine,
  MaterialLineEditor,
  createEmptyMaterialLine,
  isMaterialLineValid,
} from '@/components/wizard/MaterialLineEditor';
import { RETURN_CONDITIONS } from '@/lib/material-types';

interface AssignedAsset {
  jiraAssetId: string;
  assetType: string;
  assetName: string;
  brand?: string;
  model: string;
  assetTag?: string;
  serialNumber: string;
}

const STEPS = ['Utilisateur', 'Matériels restitués', 'Prévisualisation', 'Confirmation'];

function conditionLabel(value: string): string {
  return RETURN_CONDITIONS.find((c) => c.value === value)?.label ?? value;
}

export default function DechargeWizardPage() {
  return (
    <Suspense fallback={null}>
      <DechargeWizardContent />
    </Suspense>
  );
}

function DechargeWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // /operations/new/decharge?offboarding=1 affiche le libellé "Offboarding"
  // dans l'UI, mais reste techniquement un document de type DECHARGE
  // (isOffboarding: true côté API), conformément à la décision produit.
  const isOffboarding = searchParams.get('offboarding') === '1';

  const [step, setStep] = useState(0);

  const [employee, setEmployee] = useState<EmployeeFormData>(EMPTY_EMPLOYEE);
  const [lines, setLines] = useState<MaterialLine[]>([createEmptyMaterialLine()]);
  const [operationDate, setOperationDate] = useState(new Date().toISOString().slice(0, 10));
  const [comments, setComments] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [assetsLoaded, setAssetsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdReference, setCreatedReference] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
  );

  const validLines = lines.filter(isMaterialLineValid);
  const checklistValid =
    !isOffboarding ||
    validLines.every((line) => {
      const needsReason =
        line.returnDisposition === 'NOT_RETURNED' ||
        ['EN_PANNE', 'ENDOMMAGE', 'PERDU'].includes(line.returnCondition);
      return !needsReason || line.exceptionReason.trim().length > 0;
    });

  async function handleConfirm() {
    setSubmitting(true);
    setError(null);
    try {
      const result = await apiFetch<{ id: string; reference: string }>('/documents/decharge', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          employee: employeeToPayload(employee),
          operationDate,
          isOffboarding,
          comments: comments || undefined,
          items: validLines.map((line) => ({
            jiraAssetId: line.jiraAssetId,
            materialType: line.materialType,
            brand: line.brand || undefined,
            model: line.model || undefined,
            assetTag: line.assetTag || undefined,
            serialNumber: line.serialNumber,
            returnCondition:
              line.returnDisposition === 'RETURNED' ? line.returnCondition : undefined,
            returnDisposition: line.returnDisposition,
            exceptionReason: line.exceptionReason.trim() || undefined,
            comment: line.comment || undefined,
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

  async function loadAssignedAssets() {
    if (!employee.externalId) return;
    setLoadingAssets(true);
    setError(null);
    try {
      const assets = await apiFetch<AssignedAsset[]>(
        `/employees/${encodeURIComponent(employee.externalId)}/assets`,
      );
      setAssetsLoaded(true);
      if (assets.length === 0) {
        setLines([]);
        return;
      }
      setLines(
        assets.map((asset) => ({
          ...createEmptyMaterialLine(),
          jiraAssetId: asset.jiraAssetId,
          materialType: asset.assetType,
          brand: asset.brand ?? '',
          model: asset.model,
          assetTag: asset.assetTag ?? '',
          serialNumber: asset.serialNumber,
        })),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les équipements Jira.');
    } finally {
      setLoadingAssets(false);
    }
  }

  return (
    <div className="max-w-3xl">
      <h1 className="mb-2 text-xl font-semibold text-slate-900">
        {isOffboarding ? 'Nouvel offboarding' : 'Nouvelle décharge'}
      </h1>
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
          <EmployeeFields
            value={employee}
            onChange={(value) => {
              setEmployee(value);
              setAssetsLoaded(false);
            }}
          />
          {isOffboarding && !employee.externalId && (
            <p className="mt-3 text-sm text-amber-700">
              Pour garantir l’exhaustivité de l’offboarding, sélectionnez le collaborateur depuis
              l’annuaire de référence.
            </p>
          )}
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-slate-700">Date</label>
            <input
              type="date"
              value={operationDate}
              onChange={(e) => setOperationDate(e.target.value)}
              className="w-full max-w-xs rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="mt-6 flex justify-end">
            <button
              onClick={() => setStep(1)}
              disabled={!isEmployeeValid(employee) || (isOffboarding && !employee.externalId)}
              className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              Continuer
            </button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div>
          {isOffboarding && employee.externalId && (
            <div className="mb-4 rounded-md border border-blue-200 bg-blue-50 p-3">
              <p className="mb-2 text-sm text-blue-800">
                Chargez la liste connue des équipements affectés depuis Jira Assets, puis indiquez
                le résultat pour chaque ligne.
              </p>
              <button
                type="button"
                onClick={loadAssignedAssets}
                disabled={loadingAssets}
                className="rounded-md border border-blue-500 px-3 py-2 text-sm font-medium text-blue-700 disabled:opacity-50"
              >
                {loadingAssets ? 'Chargement...' : 'Charger les équipements attribués'}
              </button>
            </div>
          )}
          {isOffboarding && assetsLoaded && lines.length === 0 ? (
            <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              Aucun équipement n’est actuellement attribué à ce collaborateur dans Jira Assets. Le
              dossier d’offboarding peut continuer avec une checklist vide.
            </p>
          ) : (
            <MaterialLineEditor
              lines={lines}
              onChange={setLines}
              showReturnCondition
              title="Checklist des équipements"
            />
          )}
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Commentaires (optionnel)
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
              disabled={
                (validLines.length === 0 && !(isOffboarding && assetsLoaded)) || !checklistValid
              }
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
              {isOffboarding ? 'Fiche décharge (offboarding)' : 'Décharge matériel IT'}
            </h2>
            <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
              <div>
                <span className="text-slate-500">Utilisateur</span>
                <div className="font-medium">
                  {employee.lastName.toUpperCase()} {employee.firstName}
                </div>
              </div>
              <div>
                <span className="text-slate-500">Email</span>
                <div className="font-medium">{employee.email || '-'}</div>
              </div>
              <div>
                <span className="text-slate-500">Département</span>
                <div className="font-medium">{employee.department || '-'}</div>
              </div>
              <div>
                <span className="text-slate-500">Site</span>
                <div className="font-medium">{employee.site || '-'}</div>
              </div>
              <div>
                <span className="text-slate-500">Date</span>
                <div className="font-medium">{operationDate}</div>
              </div>
            </div>
            <hr className="mb-4 border-slate-200" />
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Matériel</h3>
            <ul className="mb-4 space-y-2 text-sm">
              {validLines.map((line) => (
                <li key={line.id} className="rounded border border-slate-100 bg-slate-50 p-2">
                  <div className="font-medium">
                    {line.materialType} {line.brand} {line.model}
                  </div>
                  <div className="text-xs text-slate-500">
                    Asset : {line.assetTag || '-'} · SN : {line.serialNumber} · État :{' '}
                    {line.returnDisposition === 'NOT_RETURNED'
                      ? 'Non restitué'
                      : conditionLabel(line.returnCondition)}
                  </div>
                  {line.exceptionReason && (
                    <div className="text-xs text-amber-700">Motif : {line.exceptionReason}</div>
                  )}
                </li>
              ))}
            </ul>
            {comments && (
              <p className="text-sm text-slate-600">
                <strong>Commentaires :</strong> {comments}
              </p>
            )}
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
