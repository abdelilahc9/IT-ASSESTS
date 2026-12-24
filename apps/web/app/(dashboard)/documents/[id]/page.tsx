'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, apiFetchBlob, apiFetchFormData } from '@/lib/api-client';
import { StatusBadge, TypeBadge } from '@/components/ui/Badge';

interface DocumentItem {
  id: string;
  assetTypeSnapshot: string;
  modelSnapshot: string;
  assetTagSnapshot?: string;
  serialNumberSnapshot: string;
  previousModelSnapshot?: string;
  previousAssetTagSnapshot?: string;
  previousSerialNumberSnapshot?: string;
  returnCondition?: string;
  comment?: string;
}

interface DocumentFileEntry {
  id: string;
  type: 'GENERATED_PDF' | 'SIGNED_DOCUMENT' | 'OTHER';
  source: 'SYSTEM' | 'PC_UPLOAD' | 'MOBILE_UPLOAD';
  originalFileName?: string;
  createdAt: string;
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
  signedFiles: { id: string; originalFileName: string; uploadedAt: string }[];
  files: DocumentFileEntry[];
  statusHistory: { toStatus: string; changedAt: string }[];
}

const POLL_INTERVAL_MS = 4000;

export default function DocumentDetailPage({ params }: { params: { id: string } }) {
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mobileLink, setMobileLink] = useState<{ uploadUrl: string; qrCodeDataUrl: string; expiresAt: string } | null>(null);
  const [creatingLink, setCreatingLink] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(() => {
    apiFetch<DocumentDetail>(`/documents/${params.id}`)
      .then(setDocument)
      .catch((err) => setError(err.message));
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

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
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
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
      const result = await apiFetch<{ uploadUrl: string; qrCodeDataUrl: string; expiresAt: string }>(
        `/documents/${params.id}/mobile-upload-link`,
        { method: 'POST' },
      );
      setMobileLink(result);
      // Le document passe en WAITING_SIGNATURE dès qu'un lien de scan est
      // créé, si ce n'était pas déjà le cas (déclenche le polling ci-dessus).
      if (document && document.status !== 'WAITING_SIGNATURE' && document.status !== 'SIGNED') {
        await apiFetch(`/documents/${params.id}/waiting-signature`, { method: 'PATCH' }).catch(() => undefined);
      }
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la génération du lien.');
    } finally {
      setCreatingLink(false);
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
                {!isReplacement && <td className="py-2">{item.returnCondition ?? '-'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Document signé</h2>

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
                <span>✓ {f.originalFileName}</span>
                <span className="text-xs text-slate-400">
                  ({f.source === 'MOBILE_UPLOAD' ? 'scan smartphone' : 'import PC'} —{' '}
                  {new Date(f.createdAt).toLocaleString('fr-FR')})
                </span>
              </li>
            ))}
            {document.signedFiles.map((f) => (
              <li key={f.id}>
                ✓ {f.originalFileName} — {new Date(f.uploadedAt).toLocaleString('fr-FR')}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-3">
          <label className="inline-block cursor-pointer rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">
            {uploading ? 'Envoi...' : 'Importer depuis ce PC'}
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={handleUpload} />
          </label>
          <button
            onClick={handleCreateMobileLink}
            disabled={creatingLink}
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
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
