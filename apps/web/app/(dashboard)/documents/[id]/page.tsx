'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, apiFetchBlob, apiFetchFormData } from '@/lib/api-client';
import { StatusBadge, TypeBadge } from '@/components/ui/Badge';

interface DocumentItem {
  id: string;
  assetTypeSnapshot: string;
  assetNameSnapshot: string;
  modelSnapshot: string;
  assetTagSnapshot?: string;
  serialNumberSnapshot: string;
  previousModelSnapshot?: string;
  previousAssetTagSnapshot?: string;
  previousSerialNumberSnapshot?: string;
  returnCondition?: string;
  returnDisposition?: string;
  exceptionReason?: string;
  exceptionApprovedAt?: string;
  exceptionApprovedBy?: { displayName: string } | null;
  exceptionApprovalNote?: string;
  comment?: string;
}

interface DocumentFileEntry {
  id: string;
  type: 'GENERATED_PDF' | 'SIGNED_DOCUMENT' | 'OTHER';
  source: 'SYSTEM' | 'PC_UPLOAD' | 'MOBILE_UPLOAD';
  originalFileName?: string;
  createdAt: string;
  signerName?: string;
  signerRole?: string;
  signatureDate?: string;
}

interface DocumentDetail {
  id: string;
  reference: string;
  type: string;
  status: string;
  operationDate: string;
  employeeNameSnapshot: string;
  employeeEmailSnapshot?: string;
  employeeDepartmentSnapshot?: string;
  employeeSiteSnapshot?: string;
  technicianNameSnapshot: string;
  comments?: string;
  isOffboarding?: boolean;
  items: DocumentItem[];
  signedFiles: {
    id: string;
    originalFileName: string;
    uploadedAt: string;
    signerName?: string;
    signerRole?: string;
    signatureDate?: string;
  }[];
  files: DocumentFileEntry[];
  statusHistory: {
    toStatus: string;
    changedAt: string;
    note?: string;
    changedBy?: { displayName: string };
  }[];
  reminders: {
    id: string;
    note: string;
    createdAt: string;
    createdBy: { displayName: string };
  }[];
  pdfGenerationStatus: string;
  pdfGenerationError?: string;
}

const POLL_INTERVAL_MS = 4000;

export default function DocumentDetailPage({ params }: { params: { id: string } }) {
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mobileLink, setMobileLink] = useState<{ uploadUrl: string; qrCodeDataUrl: string; expiresAt: string } | null>(null);
  const [creatingLink, setCreatingLink] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [signerRole, setSignerRole] = useState('');
  const [signatureDate, setSignatureDate] = useState(new Date().toISOString().slice(0, 10));
  const [reminderNote, setReminderNote] = useState('Relance effectuée hors application.');
  const [currentRole, setCurrentRole] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(() => {
    apiFetch<DocumentDetail>(`/documents/${params.id}`)
      .then(setDocument)
      .catch((err) => setError(err.message));
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const user = window.localStorage.getItem('user');
    if (user) {
      try {
        setCurrentRole(JSON.parse(user).role ?? '');
      } catch {
        setCurrentRole('');
      }
    }
  }, []);

  // Polling : uniquement actif tant que le document est en attente de
  // signature, arrêté dès que le statut change (§24 / §8 du cahier des
  // charges — pas de WebSocket/SSE nécessaire pour cette V1).
  useEffect(() => {
    if (!document) return;

    const shouldPoll = document.status === 'WAITING_SIGNATURE' || document.status === 'PRINTED';

    if (shouldPoll && !pollRef.current) {
      pollRef.current = setInterval(load, POLL_INTERVAL_MS);
    }
    if (!shouldPoll && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [document, load]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (signerName.trim().length < 2 || !signatureDate) {
      setError('Le nom et la date déclarés du signataire sont obligatoires.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('signerName', signerName.trim());
      formData.append('signerRole', signerRole.trim());
      formData.append('signatureDate', signatureDate);
      await apiFetchFormData(`/documents/${params.id}/signed-file`, formData);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur upload.');
    } finally {
      setUploading(false);
    }
  }

  /**
   * Ouvre le PDF du document dans un nouvel onglet.
   *
   * La route backend est protégée par JWT : on ne peut donc pas y pointer
   * un lien direct. Le fichier est récupéré via fetch authentifié puis
   * affiché depuis une URL blob locale.
   *
   * L'onglet est ouvert AVANT l'await pour rester dans le geste
   * utilisateur et ne pas être bloqué par le bloqueur de pop-ups.
   */
  const openPdf = useCallback(async () => {
    setError(null);
    const newTab = window.open('', '_blank');

    try {
      const blob = await apiFetchBlob(`/documents/${params.id}/download`);
      const blobUrl = URL.createObjectURL(blob);

      if (newTab && !newTab.closed) {
        newTab.location.href = blobUrl;
      } else {
        // Pop-up bloquée : on retombe sur un téléchargement classique.
        const link = window.document.createElement('a');
        link.href = blobUrl;
        link.download = `${document?.reference ?? 'document'}.pdf`;
        window.document.body.appendChild(link);
        link.click();
        link.remove();
      }

      // Libération différée : révoquer immédiatement empêcherait
      // l'onglet de charger le contenu.
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      newTab?.close();
      setError(err instanceof Error ? err.message : 'Impossible d\'ouvrir le PDF.');
    }
  }, [params.id, document?.reference]);

  async function handlePrint() {
    try {
      await apiFetch(`/documents/${params.id}/printed`, { method: 'PATCH' });
      await openPdf();
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.');
    }
  }

  async function handleCreateMobileLink() {
    setCreatingLink(true);
    setError(null);
    try {
      if (document && ['GENERATED', 'PRINTED'].includes(document.status)) {
        await apiFetch(`/documents/${params.id}/waiting-signature`, { method: 'PATCH' });
      }
      const result = await apiFetch<{ uploadUrl: string; qrCodeDataUrl: string; expiresAt: string }>(
        `/documents/${params.id}/mobile-upload-link`,
        { method: 'POST' },
      );
      setMobileLink(result);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la génération du lien.');
    } finally {
      setCreatingLink(false);
    }
  }

  async function handleRetryPdf() {
    setError(null);
    try {
      const updated = await apiFetch<DocumentDetail>(`/documents/${params.id}/retry-pdf`, {
        method: 'POST',
      });
      setDocument(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'La génération PDF a échoué.');
    }
  }

  async function handleRecordReminder() {
    setError(null);
    try {
      await apiFetch(`/documents/${params.id}/reminders`, {
        method: 'POST',
        body: JSON.stringify({ note: reminderNote }),
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer la relance.');
    }
  }

  async function handleApproveException(itemId: string) {
    setError(null);
    try {
      const updated = await apiFetch<DocumentDetail>(
        `/documents/${params.id}/items/${itemId}/approve-exception`,
        { method: 'PATCH', body: JSON.stringify({}) },
      );
      setDocument(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’approuver cette exception.');
    }
  }

  async function handleArchive() {
    try {
      await apiFetch(`/documents/${params.id}/archive`, { method: 'PATCH' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l\'archivage.');
    }
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!document) return <p className="text-sm text-slate-500">Chargement...</p>;

  const signedDocumentFiles = document.files.filter((f) => f.type === 'SIGNED_DOCUMENT');
  const isReplacement = document.type === 'REMPLACEMENT';
  const canPrint = ['GENERATED', 'PRINTED'].includes(document.status);

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{document.reference}</h1>
          <div className="mt-1 flex items-center gap-2">
            <TypeBadge type={document.type} />
            <StatusBadge status={document.status} />
            {document.isOffboarding && (
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-medium text-purple-700">
                Offboarding
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={openPdf}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Voir le PDF
          </button>
          <button
            onClick={handlePrint}
            disabled={!canPrint}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Imprimer
          </button>
        </div>
      </div>

      <p className="mb-6 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500">
        Imprimer 2 exemplaires : une copie pour le collaborateur, une copie pour le service IT.
        Les deux copies doivent être signées avant le scan de la copie IT.
      </p>

      {document.status === 'DRAFT' && document.pdfGenerationStatus === 'FAILED' && (
        <section className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <p className="mb-3 text-sm text-amber-800">
            {document.pdfGenerationError ?? 'Le PDF n’a pas pu être généré.'}
          </p>
          <button
            onClick={handleRetryPdf}
            className="rounded-md bg-amber-700 px-3 py-2 text-sm font-medium text-white"
          >
            Relancer la génération PDF
          </button>
        </section>
      )}

      <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Collaborateur</h2>
        <p className="text-sm text-slate-600">
          {document.employeeNameSnapshot}
          {document.employeeEmailSnapshot ? ` · ${document.employeeEmailSnapshot}` : ''}
        </p>
        <p className="text-sm text-slate-600">
          {document.employeeDepartmentSnapshot ?? '-'} · {document.employeeSiteSnapshot ?? '-'}
        </p>
        <p className="mt-1 text-sm text-slate-600">Technicien : {document.technicianNameSnapshot}</p>
        {document.comments && (
          <p className="mt-1 text-sm text-slate-500">Commentaires : {document.comments}</p>
        )}
      </section>

      <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Matériel</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-400">
            <tr>
              <th className="py-1">Type</th>
              {isReplacement && <th className="py-1">Ancien</th>}
              <th className="py-1">{isReplacement ? 'Nouveau' : 'Modèle'}</th>
              <th className="py-1">Asset Tag</th>
              <th className="py-1">N° série</th>
              {!isReplacement && <th className="py-1">État</th>}
            </tr>
          </thead>
          <tbody>
            {document.items.map((item) => (
              <tr key={item.id} className="border-t border-slate-100">
                <td className="py-2">{item.assetTypeSnapshot}</td>
                {isReplacement && (
                  <td className="py-2 text-slate-500">
                    {item.previousModelSnapshot} ({item.previousAssetTagSnapshot ?? '-'} /{' '}
                    {item.previousSerialNumberSnapshot})
                  </td>
                )}
                <td className="py-2">{item.modelSnapshot}</td>
                <td className="py-2">{item.assetTagSnapshot ?? '-'}</td>
                <td className="py-2">{item.serialNumberSnapshot}</td>
                {!isReplacement && (
                  <td className="py-2">
                    {item.returnDisposition === 'NOT_RETURNED'
                      ? 'Non restitué'
                      : item.returnCondition ?? '-'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {document.isOffboarding &&
          document.items.map((item) => {
            const exceptionRequired =
              item.returnDisposition === 'NOT_RETURNED' ||
              ['EN_PANNE', 'ENDOMMAGE', 'PERDU'].includes(item.returnCondition ?? '');
            if (!exceptionRequired) return null;
            return (
              <div
                key={`${item.id}-exception`}
                className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-sm"
              >
                <p>
                  {item.assetNameSnapshot}: {item.exceptionReason || 'Motif manquant'}
                </p>
                {item.exceptionApprovedAt ? (
                  <p className="mt-1 text-xs text-emerald-700">
                    Approuvée par {item.exceptionApprovedBy?.displayName ?? 'IT Manager'} le{' '}
                    {new Date(item.exceptionApprovedAt).toLocaleString('fr-FR')}
                    {item.exceptionApprovalNote ? ` — ${item.exceptionApprovalNote}` : ''}
                  </p>
                ) : (
                  <p className="mt-1 flex items-center justify-between text-xs text-amber-800">
                    En attente d’approbation IT Manager
                    {['ADMIN', 'IT_MANAGER'].includes(currentRole) && (
                      <button
                        onClick={() => handleApproveException(item.id)}
                        className="rounded bg-amber-700 px-2 py-1 text-white"
                      >
                        Approuver l’exception
                      </button>
                    )}
                  </p>
                )}
              </div>
            );
          })}
      </section>

      <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Document signé</h2>

        <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="text-xs text-slate-600">
            Nom déclaré du signataire *
            <input
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              required
            />
          </label>
          <label className="text-xs text-slate-600">
            Qualité / rôle
            <input
              value={signerRole}
              onChange={(e) => setSignerRole(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600">
            Date déclarée de signature *
            <input
              type="date"
              value={signatureDate}
              onChange={(e) => setSignatureDate(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              required
            />
          </label>
        </div>
        <p className="mb-3 text-xs text-slate-500">
          Ces informations sont déclarées lors du dépôt du scan ; l’application ne vérifie pas
          électroniquement l’identité du signataire.
        </p>

        {signedDocumentFiles.length === 0 && document.signedFiles.length === 0 ? (
          <p className="mb-3 text-sm text-slate-500">
            {document.status === 'WAITING_SIGNATURE'
              ? 'En attente du document signé...'
              : "Aucun document signé n'a encore été ajouté."}
          </p>
        ) : (
          <ul className="mb-3 space-y-1 text-sm text-slate-600">
            {signedDocumentFiles.map((f) => (
              <li key={f.id} className="flex items-center gap-2">
                <span>✓ {f.originalFileName} — {f.signerName ?? 'Signataire non renseigné'}</span>
                <span className="text-xs text-slate-400">
                  ({f.source === 'MOBILE_UPLOAD' ? 'scan smartphone' : 'import PC'} —{' '}
                  {f.signatureDate
                    ? `signé le ${new Date(f.signatureDate).toLocaleDateString('fr-FR')} · `
                    : ''}
                  {new Date(f.createdAt).toLocaleString('fr-FR')})
                </span>
              </li>
            ))}
            {document.signedFiles.map((f) => (
              <li key={f.id}>
                ✓ {f.originalFileName} — {f.signerName ?? 'Signataire non renseigné'}
                {f.signatureDate && ` · signé le ${new Date(f.signatureDate).toLocaleDateString('fr-FR')}`}
                {' · '}{new Date(f.uploadedAt).toLocaleString('fr-FR')}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-3">
          <label className={`inline-block rounded-md px-4 py-2 text-sm font-medium text-white ${
            ['ARCHIVED', 'CANCELLED'].includes(document.status)
              ? 'cursor-not-allowed bg-slate-400'
              : 'cursor-pointer bg-brand-500 hover:bg-brand-600'
          }`}>
            {uploading ? 'Envoi...' : 'Importer depuis ce PC'}
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
              disabled={uploading || ['ARCHIVED', 'CANCELLED'].includes(document.status)}
              onChange={handleUpload}
            />
          </label>
          <button
            onClick={handleCreateMobileLink}
            disabled={
              creatingLink ||
              !['GENERATED', 'PRINTED', 'WAITING_SIGNATURE'].includes(document.status)
            }
            className="rounded-md border border-brand-500 px-4 py-2 text-sm font-medium text-brand-600 hover:bg-brand-50 disabled:opacity-50"
          >
            {creatingLink ? 'Génération du lien...' : 'Scanner avec smartphone'}
          </button>
        </div>

        {mobileLink && (
          <div className="mt-4 flex items-center gap-4 rounded-md border border-slate-200 bg-slate-50 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mobileLink.qrCodeDataUrl} alt="QR code de scan" className="h-32 w-32" />
            <div className="text-sm text-slate-600">
              <p className="mb-1 font-medium text-slate-800">
                Scannez ce QR code avec le smartphone du technicien
              </p>
              <p className="text-xs text-slate-500">
                Lien valable jusqu&apos;à {new Date(mobileLink.expiresAt).toLocaleTimeString('fr-FR')}.
                Usage unique.
              </p>
              <p className="mt-2 text-xs text-slate-400">
                Le document reste ouvert : la signature reçue apparaîtra automatiquement ci-dessus.
              </p>
            </div>
          </div>
        )}
      </section>

      {document.status === 'WAITING_SIGNATURE' && (
        <section className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
          <h2 className="mb-2 text-sm font-semibold text-blue-800">Relance de signature</h2>
          <p className="mb-2 text-xs text-blue-700">
            Enregistrez une relance effectuée hors application. Aucun courriel n’est envoyé par cette
            action.
          </p>
          <textarea
            value={reminderNote}
            onChange={(e) => setReminderNote(e.target.value)}
            rows={2}
            className="mb-2 w-full rounded border border-blue-200 px-2 py-1.5 text-sm"
          />
          <button
            onClick={handleRecordReminder}
            disabled={!reminderNote.trim()}
            className="rounded bg-blue-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Enregistrer la relance
          </button>
          {document.reminders.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-slate-600">
              {document.reminders.map((reminder) => (
                <li key={reminder.id}>
                  {new Date(reminder.createdAt).toLocaleString('fr-FR')} —{' '}
                  {reminder.createdBy.displayName}: {reminder.note}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {document.status === 'SIGNED' && (
        <section className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
          <p className="mb-3 text-sm text-emerald-700">
            Document signé reçu. Vérifiez le scan avant d&apos;archiver définitivement le dossier.
          </p>
          <button
            onClick={handleArchive}
            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Archiver
          </button>
        </section>
      )}

      {document.status === 'ARCHIVED' && (
        <p className="mb-6 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-600">
          Ce dossier est archivé. Les informations et fichiers sont conservés tels qu&apos;ils étaient
          au moment de l&apos;opération.
        </p>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Historique</h2>
        <ul className="text-sm text-slate-600">
          {document.statusHistory.map((h, idx) => (
            <li key={idx}>
              {new Date(h.changedAt).toLocaleString('fr-FR')} — <StatusBadge status={h.toStatus} />
              {h.changedBy ? ` · ${h.changedBy.displayName}` : ''}
              {h.note ? ` · ${h.note}` : ''}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
