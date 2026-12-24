/**
 * Politique de mot de passe unique des comptes locaux.
 *
 * Centralisée ici pour que la création et la réinitialisation ne puissent
 * pas diverger : une exigence relâchée d'un seul côté ouvrirait une voie
 * pour contourner l'autre.
 */
export const PASSWORD_POLICY = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/;

export const PASSWORD_POLICY_MESSAGE =
  'Le mot de passe doit contenir au moins une minuscule, une majuscule, un chiffre et un caractère spécial.';

/** Coût bcrypt des comptes réels, supérieur au coût 10 du seed de développement. */
export const BCRYPT_COST = 12;
