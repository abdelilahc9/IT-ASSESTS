'use client';

export interface EmployeeFormData {
  lastName: string;
  firstName: string;
  employeeNumber: string;
  email: string;
  department: string;
  jobTitle: string;
  site: string;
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

/**
 * Section "Utilisateur" du wizard, saisie manuelle (V1). Aucun appel
 * réseau ici : toutes les valeurs sont tapées directement par le
 * technicien.
 */
export function EmployeeFields({
  value,
  onChange,
}: {
  value: EmployeeFormData;
  onChange: (value: EmployeeFormData) => void;
}) {
  function set<K extends keyof EmployeeFormData>(key: K, fieldValue: string) {
    onChange({ ...value, [key]: fieldValue });
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Nom *</label>
        <input
          value={value.lastName}
          onChange={(e) => set('lastName', e.target.value)}
          required
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Prénom *</label>
        <input
          value={value.firstName}
          onChange={(e) => set('firstName', e.target.value)}
          required
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Matricule</label>
        <input
          value={value.employeeNumber}
          onChange={(e) => set('employeeNumber', e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
        <input
          type="email"
          value={value.email}
          onChange={(e) => set('email', e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Département</label>
        <input
          value={value.department}
          onChange={(e) => set('department', e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Fonction</label>
        <input
          value={value.jobTitle}
          onChange={(e) => set('jobTitle', e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Site</label>
        <input
          value={value.site}
          onChange={(e) => set('site', e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>
    </div>
  );
}

export function employeeToPayload(value: EmployeeFormData) {
  return {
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
