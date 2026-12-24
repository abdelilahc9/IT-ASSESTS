const STATUS_STYLES: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  GENERATED: 'bg-blue-100 text-blue-700',
  PRINTED: 'bg-indigo-100 text-indigo-700',
  WAITING_SIGNATURE: 'bg-amber-100 text-amber-700',
  SIGNED: 'bg-emerald-100 text-emerald-700',
  ARCHIVED: 'bg-slate-200 text-slate-600',
  CANCELLED: 'bg-red-100 text-red-700',
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Brouillon',
  GENERATED: 'Généré',
  PRINTED: 'Imprimé',
  WAITING_SIGNATURE: 'En attente de signature',
  SIGNED: 'Signé',
  ARCHIVED: 'Archivé',
  CANCELLED: 'Annulé',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-700';
  const label = STATUS_LABELS[status] ?? status;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${style}`}>
      {label}
    </span>
  );
}

const TYPE_LABELS: Record<string, string> = {
  AFFECTATION: 'Affectation',
  DECHARGE: 'Décharge',
  REMPLACEMENT: 'Remplacement',
};

export function TypeBadge({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-medium text-brand-700">
      {TYPE_LABELS[type] ?? type}
    </span>
  );
}
