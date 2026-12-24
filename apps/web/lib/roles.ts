/**
 * Rôles applicatifs. Doit rester synchronisé avec l'enum `UserRole` du
 * schema.prisma et de `apps/api/src/auth/roles.enum.ts`.
 */
export const USER_ROLES = ['ADMIN', 'IT_MANAGER', 'IT_AGENT', 'VIEWER'] as const;

export type UserRole = (typeof USER_ROLES)[number];

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrateur',
  IT_MANAGER: 'Manager IT',
  IT_AGENT: 'Agent IT',
  VIEWER: 'Visualiseur',
};

/**
 * Libellé lisible d'un rôle. Le paramètre est typé `string` et non `UserRole`
 * car la valeur provient du localStorage ou de l'API : un rôle ajouté côté
 * backend sans mise à jour du frontend doit s'afficher tel quel plutôt que de
 * produire une case vide.
 */
export function roleLabel(role: string | undefined | null): string {
  if (!role) return 'Utilisateur';
  return ROLE_LABELS[role as UserRole] ?? role;
}

/** Description du périmètre de chaque rôle, affichée à la création d'un compte. */
export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  ADMIN: 'Accès complet, y compris la gestion des comptes utilisateurs.',
  IT_MANAGER: 'Supervision des opérations et des documents.',
  IT_AGENT: 'Création et suivi des documents au quotidien.',
  VIEWER: 'Consultation uniquement, sans création de document.',
};
