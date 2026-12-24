/**
 * Types de matériel proposés dans le formulaire de saisie manuelle.
 * Reste une liste fermée côté UI pour homogénéiser les documents, mais le
 * champ stocké en base (assetTypeSnapshot) est une simple chaîne : ajouter
 * une nouvelle valeur ici n'impose pas de migration de base de données.
 */
export enum MaterialType {
  LAPTOP = 'Laptop',
  DESKTOP = 'Desktop',
  ECRAN = 'Écran',
  CASQUE = 'Casque',
  SOURIS = 'Souris',
  CLAVIER = 'Clavier',
  CHARGEUR = 'Chargeur',
  DOCKING_STATION = 'Docking Station',
  GSM = 'GSM',
  IPAD = 'iPad',
  MODEM_MIFI = 'Modem MiFi',
  CLE_USB = 'Clé USB',
  HDD = 'HDD',
  BADGE = 'Badge',
  CARTABLE = 'Cartable',
  AUTRE = 'Autre',
}
