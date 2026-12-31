# Sources de référence métier

## Décision retenue

| Donnée | Source de référence | Usage dans l’application |
| --- | --- | --- |
| Collaborateurs | Microsoft Entra ID | Recherche, sélection et instantané du collaborateur au moment de l’opération |
| Équipements | Jira Assets | Recherche/sélection d’objets, identifiant Jira conservé avec l’instantané documentaire |
| Comptes et rôles applicatifs | Base de l’application | Authentification et autorisations IT Manager / agent |
| Documents et signatures scannées | Base et stockage documentaire de l’application | Historique immuable, PDF et preuves déclaratives de dépôt |

## Entra ID

Le backend propose `EMPLOYEE_DIRECTORY_MODE=entra` pour interroger Microsoft
Graph en lecture seule. L’application utilise le flux client credentials et
demande les champs d’annuaire utilisés par le processus : ID, nom/prénom,
email, matricule (`employeeId`), département, fonction, site et activation du
compte.

Configuration :

- `ENTRA_TENANT_ID`
- `ENTRA_CLIENT_ID`
- `ENTRA_CLIENT_SECRET`
- permission applicative Microsoft Graph `User.Read.All`, avec consentement
  administrateur selon la politique de l’organisation.

`EMPLOYEE_DIRECTORY_MODE=mock` reste le mode de développement. En mode Entra,
les identifiants d’application sont obligatoires ; une recherche trop courte
ne déclenche aucun appel Graph. Les fiches inactives ne sont pas proposées.
Une sélection Entra est conservée dans `employeeExternalId` et les valeurs du
document restent des snapshots : une mise à jour ultérieure de l’annuaire ne
réécrit pas les documents existants.

## Jira Assets

Le mode mock permet de tester la recherche d’équipements, l’import des objets
affectés dans une checklist d’offboarding et la conservation de leurs
identifiants `jiraAssetId`. Le frontend ne parle jamais directement à Jira.

**Le connecteur Jira live n’est pas activé** : `LiveJiraProvider` reste un
stub, et `JIRA_MODE=live` échoue explicitement. La décision Jira Assets comme
source des équipements est prise, mais le raccordement de production attend
les éléments d’administration listés dans
[l’investigation Jira](./jira-investigation.md) : cloud ID, workspace ID,
attributs réels, permission lecture seule et méthode d’authentification.
Il faut également confirmer la correspondance entre l’email Entra et
l’identité d’assignation des objets Jira Assets. Aucune valeur d’API ou
correspondance n’est inventée.

La recherche des équipements et la checklist testée en mode mock ne certifient
donc pas la compatibilité avec le tenant Jira de production.

## Garanties et décisions restantes

- Aucun endpoint d’écriture Jira n’est prévu ; les données externes sont
  lues, et l’application conserve des snapshots documentaires.
- La saisie manuelle reste disponible en secours et n’est pas une preuve que
  les données correspondent à la source de référence.
- Les recherches d’employés sont journalisées sans enregistrer le texte de la
  requête.
- Le scan de signature conserve le nom, le rôle et la date déclarés par
  l’expéditeur. Ces métadonnées ne vérifient pas l’identité ni la valeur
  juridique du signataire.
- Les relances sont actuellement enregistrées comme actions manuelles ;
  aucun email/SMS n’est envoyé. Le transport de notification, ses modèles,
  destinataires et SLA requièrent une validation et une configuration SMTP.
