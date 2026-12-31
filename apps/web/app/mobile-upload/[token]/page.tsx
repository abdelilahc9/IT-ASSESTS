'use client';

import { useEffect, useState } from 'react';

interface UploadContext {
  reference: string;
  type: string;
  status: string;
}

interface CapturedPage {
  id: string;
  file: File;
  previewUrl: string;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

const TYPE_LABELS: Record<string, string> = {
  AFFECTATION: 'Affectation',
  DECHARGE: 'Décharge',
  REMPLACEMENT: 'Remplacement',
};

/**
 * Page mobile ouverte en scannant le QR code affiché sur le PC du
 * technicien. Volontairement minimaliste : pas de sidebar, pas
 * d'authentification classique (protégée uniquement par le token présent
 * dans l'URL, à usage unique et de courte durée de vie).
 */
export default function MobileUploadPage({ params }: { params: { token: string } }) {
  const [context, setContext] = useState<UploadContext | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pages, setPages] = useState<CapturedPage[]>([]);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [signerRole, setSignerRole] = useState('');
  const [signatureDate, setSignatureDate] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    fetch(`${API_BASE_URL}/mobile-upload/${params.token}`)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({ message: 'Lien invalide.' }));
          throw new Error(body.message ?? 'Lien invalide.');
        }
        return res.json();
      })
      .then(setContext)
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Lien invalide.'));
  }, [params.token]);

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const newPages: CapturedPage[] = Array.from(fileList).map((file) => ({
      id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setPages((prev) => [...prev, ...newPages]);
  }

  function removePage(id: string) {
    setPages((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleSend() {
    if (pages.length === 0) return;
    setSending(true);
    setSendError(null);
    try {
      const formData = new FormData();
      pages.forEach((page) => formData.append('files', page.file, page.file.name));
      formData.append('signerName', signerName.trim());
      formData.append('signerRole', signerRole.trim());
      formData.append('signatureDate', signatureDate);

      const response = await fetch(`${API_BASE_URL}/mobile-upload/${params.token}`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({ message: 'Erreur lors de l\'envoi.' }));
        throw new Error(body.message ?? 'Erreur lors de l\'envoi.');
      }

      setSent(true);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Erreur lors de l\'envoi.');
    } finally {
      setSending(false);
    }
  }

  if (loadError) {
    return (
      <MobilePageShell>
        <p className="text-center text-sm text-red-600">{loadError}</p>
      </MobilePageShell>
    );
  }

  if (sent) {
    return (
      <MobilePageShell>
        <div className="text-center">
          <p className="mb-2 text-3xl">✓</p>
          <p className="mb-1 text-base font-semibold text-emerald-700">Document envoyé avec succès.</p>
          <p className="text-sm text-slate-600">
            Le document signé a été enregistré. Vous pouvez fermer cette page.
          </p>
        </div>
      </MobilePageShell>
    );
  }

  if (!context) {
    return (
      <MobilePageShell>
        <p className="text-center text-sm text-slate-500">Chargement...</p>
      </MobilePageShell>
    );
  }

  return (
    <MobilePageShell>
      <div className="mb-4 rounded-md bg-slate-50 p-3 text-sm">
        <p className="font-semibold text-slate-800">{context.reference}</p>
        <p className="text-slate-600">{TYPE_LABELS[context.type] ?? context.type}</p>
        <p className="text-xs text-slate-500">Statut : en attente du scan signé</p>
      </div>

      {sendError && <p className="mb-3 text-sm text-red-600">{sendError}</p>}

      <div className="mb-4 space-y-3">
        <label className="block text-sm text-slate-700">
          Nom déclaré du signataire *
          <input
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            required
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block text-sm text-slate-700">
          Qualité / rôle du signataire
          <input
            value={signerRole}
            onChange={(e) => setSignerRole(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block text-sm text-slate-700">
          Date déclarée de signature *
          <input
            type="date"
            value={signatureDate}
            onChange={(e) => setSignatureDate(e.target.value)}
            required
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        <p className="text-xs text-slate-500">
          Ces informations sont déclarées par l’expéditeur et ne constituent pas une vérification
          électronique de l’identité du signataire.
        </p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2">
        {/* capture="environment" ouvre directement l'appareil photo arrière
            sur la majorité des navigateurs mobiles ; le champ reste un
            simple <input type="file"> pour garder un fallback universel
            (sélection depuis la galerie / fichiers) sans dépendance à une
            API caméra complexe. */}
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-brand-500 bg-white py-4 text-sm font-medium text-brand-600">
          Prendre une photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
        </label>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-slate-300 bg-white py-4 text-sm font-medium text-slate-700">
          Sélectionner un fichier
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            multiple
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
        </label>
      </div>

      {pages.length > 0 && (
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-slate-500">
            Pages capturées : {pages.length}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {pages.map((page, idx) => (
              <div key={page.id} className="relative rounded border border-slate-200 p-1">
                {page.file.type === 'application/pdf' ? (
                  <div className="flex h-16 items-center justify-center bg-slate-100 text-xs text-slate-500">
                    PDF
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={page.previewUrl} alt={`Page ${idx + 1}`} className="h-16 w-full object-cover" />
                )}
                <button
                  onClick={() => removePage(page.id)}
                  className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white"
                  aria-label="Supprimer cette page"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <label className="mt-2 inline-block cursor-pointer text-xs text-brand-600 underline">
            + Ajouter une page
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
          </label>
        </div>
      )}

      <button
        onClick={handleSend}
        disabled={pages.length === 0 || sending || signerName.trim().length < 2 || !signatureDate}
        className="w-full rounded-md bg-brand-500 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
      >
        {sending ? 'Envoi...' : 'Envoyer'}
      </button>
    </MobilePageShell>
  );
}

function MobilePageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-8">
      <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-sm">
        <p className="mb-4 text-center text-xs font-semibold uppercase tracking-wide text-brand-600">
          Service IT
        </p>
        {children}
      </div>
    </div>
  );
}
