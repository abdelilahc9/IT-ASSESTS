/**
 * Contrat d'accès à Jira, strictement en LECTURE.
 *
 * IMPORTANT :
 * - Aucune méthode d'écriture (create/update/delete) ne doit jamais être
 *   ajoutée à cette interface. L'application ne doit jamais modifier Jira.
 * - Cette interface est le SEUL point de contact autorisé avec Jira.
 *   Aucun autre module ne doit importer un client Jira directement.
 * - Le frontend n'a jamais accès à cette interface : elle est exposée
 *   uniquement via des endpoints backend (EmployeesController, etc.).
 */

export interface JiraEmployee {
  /** Identifiant Jira de l'utilisateur (accountId ou équivalent). */
  jiraAccountId: string;
  fullName: string;
  email: string;
  employeeNumber?: string;
  department?: string;
  jobTitle?: string;
}

export interface JiraAsset {
  /** Identifiant de l'objet Jira Assets (Object ID). */
  jiraAssetId: string;
  assetType: string; // ex: Laptop, Casque, Souris, Écran...
  assetName: string; // ex: "Dell Latitude 5530"
  brand?: string;
  model: string;
  assetTag?: string;
  serialNumber: string;
  status?: string; // statut Jira de l'asset (ex: En service, En stock...)
  /** jiraAccountId de l'utilisateur actuellement affecté, si applicable. */
  assignedToAccountId?: string;
}

export interface IJiraProvider {
  /**
   * Recherche des employés par nom, prénom, email ou matricule.
   * Lecture seule.
   */
  searchEmployees(query: string): Promise<JiraEmployee[]>;

  /**
   * Récupère un employé par son identifiant Jira.
   */
  getEmployee(jiraAccountId: string): Promise<JiraEmployee | null>;

  /**
   * Récupère les équipements actuellement affectés à un employé.
   */
  getAssetsByEmployee(jiraAccountId: string): Promise<JiraAsset[]>;

  /**
   * Récupère un asset par son identifiant Jira Assets (Object ID).
   */
  getAsset(jiraAssetId: string): Promise<JiraAsset | null>;

  /**
   * Recherche globale d'assets (utile pour l'étape "Affectation" quand le
   * matériel n'est pas encore lié à un employé).
   */
  searchAssets(query: string): Promise<JiraAsset[]>;
}

export const JIRA_PROVIDER = Symbol('JIRA_PROVIDER');
