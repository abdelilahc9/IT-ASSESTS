import Link from 'next/link';

const OPERATIONS = [
  { href: '/operations/new/affectation', label: 'Affectation', description: 'Attribuer du matériel à un collaborateur.' },
  { href: '/operations/new/decharge', label: 'Décharge', description: 'Enregistrer la restitution de matériel.' },
  {
    href: '/operations/new/decharge?offboarding=1',
    label: 'Offboarding',
    description: "Décharge matériel dans le cadre d'un départ (variante de la décharge).",
  },
  { href: '/operations/new/remplacement', label: 'Remplacement', description: 'Remplacer un ancien matériel par un nouveau.' },
];

export default function NewOperationPage() {
  return (
    <div>
      <h1 className="mb-6 text-xl font-semibold text-slate-900">Que souhaitez-vous faire ?</h1>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {OPERATIONS.map((op) => (
          <Link
            key={op.href}
            href={op.href}
            className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
          >
            <h2 className="mb-1 text-base font-semibold text-brand-700">{op.label}</h2>
            <p className="text-sm text-slate-500">{op.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
