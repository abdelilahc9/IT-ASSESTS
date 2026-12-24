/**
 * Types de matériel proposés dans les formulaires de saisie manuelle.
 * Doit rester cohérent avec apps/api/src/documents/dto/material-type.enum.ts
 * (liste fermée côté UI, mais stockée comme simple chaîne en base : ajouter
 * une valeur ici n'impose pas de migration).
 */
export const MATERIAL_TYPES = [
  'Laptop',
  'Desktop',
  'Écran',
  'Casque',
  'Souris',
  'Clavier',
  'Chargeur',
  'Docking Station',
  'GSM',
  'iPad',
  'Modem MiFi',
  'Clé USB',
  'HDD',
  'Badge',
  'Cartable',
  'Autre',
] as const;

export type MaterialType = (typeof MATERIAL_TYPES)[number];

export const RETURN_CONDITIONS = [
  { value: 'BON_ETAT', label: 'Bon état' },
  { value: 'EN_PANNE', label: 'En panne' },
  { value: 'ENDOMMAGE', label: 'Endommagé' },
  { value: 'PERDU', label: 'Perdu' },
  { value: 'AUTRE', label: 'Autre' },
] as const;

export const REPLACEMENT_REASONS = [
  { value: 'PANNE', label: 'Panne' },
  { value: 'CASSE', label: 'Casse' },
  { value: 'PERTE', label: 'Perte' },
  { value: 'VOL', label: 'Vol' },
  { value: 'OBSOLESCENCE', label: 'Obsolescence' },
  { value: 'UPGRADE', label: 'Upgrade' },
  { value: 'AUTRE', label: 'Autre' },
] as const;
