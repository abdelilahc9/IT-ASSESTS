/**
 * Classes Tailwind partagées par les formulaires d'administration.
 *
 * Le projet n'a pas de composants Input/Button réutilisables : les classes
 * sont écrites en ligne dans chaque page. Les centraliser ici évite que les
 * champs de deux onglets voisins divergent visuellement.
 */
export const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none';

export const LABEL_CLASS = 'mb-1 block text-sm font-medium text-slate-700';

export const CARD_CLASS = 'rounded-lg border border-slate-200 bg-white p-5 shadow-sm';

export const PRIMARY_BUTTON_CLASS =
  'rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50';

export const SECONDARY_BUTTON_CLASS =
  'rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

export const DANGER_BUTTON_CLASS =
  'rounded-md border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40';

export const ERROR_BOX_CLASS =
  'rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700';

export const SUCCESS_BOX_CLASS =
  'rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800';

/**
 * Politique de mot de passe, miroir de `apps/api/src/users/dto/password-policy.ts`.
 * Permet un retour immédiat sans aller-retour réseau ; le serveur reste seul
 * juge, cette vérification est purement ergonomique.
 */
export function passwordIssues(password: string): string[] {
  const issues: string[] = [];
  if (password.length < 12) issues.push('12 caractères minimum');
  if (!/[a-z]/.test(password)) issues.push('une minuscule');
  if (!/[A-Z]/.test(password)) issues.push('une majuscule');
  if (!/\d/.test(password)) issues.push('un chiffre');
  if (!/[^A-Za-z0-9]/.test(password)) issues.push('un caractère spécial');
  return issues;
}
