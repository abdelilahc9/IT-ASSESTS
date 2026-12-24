/**
 * Identité de la société imprimée sur les documents (en-tête et pied de
 * page légal).
 *
 * Ces valeurs constituent désormais le REPLI : l'identité réellement utilisée
 * est stockée en base (clé `pdf.company.identity`) et modifiable par un
 * administrateur depuis /admin. Les valeurs ci-dessous sont reprises telles
 * quelles du modèle Word officiel « Fiche Affectation » et servent tant que
 * rien n'a été enregistré, afin qu'une génération de document ne puisse
 * jamais échouer faute de configuration.
 */
export interface CompanyIdentity {
  /** Raison sociale telle qu'elle apparaît dans le corps du document. */
  legalName: string;
  /** Adresse complète du siège, affichée dans le pied de page. */
  addressLine: string;
  /** Téléphones du siège, affichés dans le pied de page. */
  phoneLine: string;
  /** Fax du siège. */
  faxLine: string;
  /** Mentions légales (RC, Patente, IF, CNSS). */
  legalMentions: string;
  /** Ville utilisée dans la formule « Fait à ... en deux exemplaires. ». */
  city: string;
  /** Libellé du service émetteur, affiché sous le logo. */
  serviceName: string;
  /** Téléphone direct du service IT. */
  servicePhone: string;
}

export const DEFAULT_COMPANY_IDENTITY: CompanyIdentity = {
  legalName: "Société d'Investissement Aérien",
  addressLine: '4, Lotissement La Colline, Sidi Maârouf - 20190 CASABLANCA',
  phoneLine: '+212 (0)65 666 777 / +212 (0)65 777 888',
  faxLine: '+212 (0) 22 58 42 28',
  legalMentions: 'RC 145387 – Patente 35190101 - IF 1103090 – CNSS 7115513',
  city: 'Casablanca',
  serviceName: 'Service IT',
  servicePhone: '+212 (0)65 555 444',
};

/** Champs modifiables, utilisés pour filtrer une entrée partielle. */
export const COMPANY_IDENTITY_FIELDS = Object.keys(
  DEFAULT_COMPANY_IDENTITY,
) as (keyof CompanyIdentity)[];
