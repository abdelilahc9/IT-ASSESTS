# Investigation Jira — Connecteur Live (LiveJiraProvider)

Statut : **NON DÉMARRÉ**. `JIRA_MODE=mock` doit rester actif tant que ce
document n'est pas complété avec des réponses confirmées.

## Ce que l'on sait aujourd'hui

- URL Jira : `https://tui.atlassian.net`
- Lien vers le schéma Assets utilisé : *Schéma d'objets - IT MOROCCO - Actifs*
- URL observée dans le navigateur :
  `https://tui.atlassian.net/jira/assets/object-schema/15?typeId=540&view=list`
  → schéma `15`, type d'objet `540` (identifiants observés côté interface web,
  pas encore confirmés côté API REST)
- Connexion actuelle : SSO Microsoft dans le navigateur, donnant accès à
  l'interface Jira/Assets.

## Ce que l'on ne sait PAS (ne rien supposer, ne rien inventer)

- `cloudId` du tenant Atlassian
- `workspaceId` Assets (distinct du cloudId, nécessaire pour l'API Assets)
- Si un API Token classique (Basic Auth email + token) est autorisé par
  l'organisation
- Si OAuth 2.0 (3LO) est activable, et par qui
- Les scopes exacts nécessaires pour une lecture Assets seule
- Les permissions API réellement accordées au compte utilisé
- La correspondance exacte entre schéma "15" / type d'objet "540" (URL web)
  et les identifiants utilisés par l'API Assets REST
- La liste des attributs disponibles sur les objets du schéma
  "IT MOROCCO - Actifs" (nom, modèle, série, statut...)
- Quel attribut représente l'utilisateur actuellement affecté à un objet

## Point de vigilance important

Le SSO Microsoft utilisé pour accéder à l'interface Jira dans le navigateur
NE constitue PAS une preuve qu'une application serveur externe peut
s'authentifier de la même façon auprès de l'API REST Jira/Assets. Une
intégration serveur à serveur nécessite généralement soit un API token
classique, soit une app OAuth 2.0 (3LO) enregistrée et approuvée par
l'organisation.

## Étapes d'investigation à mener (avec un administrateur Atlassian)

1. Confirmer qu'il s'agit bien de Jira Cloud + Jira Service Management
   Assets (et non Data Center, ni simples issues Jira avec champs custom).
2. Obtenir le `cloudId` du tenant (généralement via
   `GET https://tui.atlassian.net/_edge/tenant_info` ou l'API
   `oauth/token/accessible-resources` en contexte OAuth).
3. Obtenir le `workspaceId` Assets associé au tenant (API Assets dédiée,
   distincte du cloudId).
4. Faire correspondre le schéma `15` / type d'objet `540` observés dans
   l'URL web avec les identifiants réels utilisés par l'API Assets REST.
5. Lister les attributs du type d'objet `540` (nom, modèle, série, statut,
   utilisateur assigné...).
6. Identifier quel attribut représente l'utilisateur actuellement affecté.
7. Déterminer la méthode d'authentification autorisée par l'organisation
   pour un accès API externe en lecture seule (API token vs OAuth 2.0 3LO
   vs Forge app).
8. Si OAuth 2.0 est utilisable, déterminer les scopes strictement
   nécessaires (lecture Assets uniquement — jamais d'écriture).
9. Déterminer si une validation/autorisation d'un administrateur Atlassian
   est nécessaire pour créer les credentials d'intégration.

## Ce qu'il faudra demander à un administrateur Atlassian

- Confirmation du produit exact (Jira Service Management + Assets) et du
  plan associé.
- Création d'un compte de service ou d'une app OAuth dédiée à
  l'intégration, avec des permissions **lecture seule** sur le schéma
  Assets "IT MOROCCO - Actifs" (aucun droit d'écriture).
- Communication du `cloudId` et du `workspaceId` Assets correspondants.
- Une réponse d'exemple (`GET` sur un objet du schéma) pour valider la
  structure réelle des données avant de coder `LiveJiraProvider`.

## Tant que ces réponses ne sont pas obtenues

- `JIRA_MODE` reste à `mock`.
- `LiveJiraProvider` reste un stub qui lève une exception explicite si
  invoqué (voir `apps/api/src/jira/providers/live-jira.provider.ts`).
- Aucune valeur (`cloudId`, `workspaceId`, tokens...) n'est inventée ou
  supposée dans le code ou la configuration.
