# Analyse métier — IT Asset Document Manager

**Date :** 30 décembre 2026<br>
**Périmètre :** parcours métier du dépôt après la première vague de mise en
œuvre des recommandations. Cette analyse ne remplace pas la validation des
règles par les équipes IT, RH, Finance et Juridique.

## 1. Synthèse exécutive

La solution couvre une partie utile du cycle documentaire du matériel
informatique : affectation à un collaborateur, restitution/décharge,
remplacement, génération PDF, collecte de la signature manuscrite scannée,
consultation et archivage.

Elle apporte déjà une bonne base de traçabilité : les données employé et
matériel sont figées dans le document, les références sont numérotées, les
changements de statut sont historisés et les fichiers signés sont associés au
document.

Le périmètre reste **documentaire**, mais les parcours disposent maintenant
d'une recherche de collaborateurs (provider Entra configurable), d'une
recherche d'équipements (provider Jira mock/live) et de snapshots avec
identifiants externes. Les workflows Entra et Jira Assets live doivent être
configurés et validés avec les administrateurs de l'organisation. Le provider
Jira live reste un stub : les tests locaux utilisent les données mock et la
saisie manuelle reste disponible en secours.

Les transitions serveur sont contrôlées atomiquement, les PDF échoués peuvent
être repris, l'offboarding porte un résultat par équipement avec approbation
des exceptions, la file « À traiter » et la page Historique sont opérationnelles.
Les scans capturent le signataire et la date déclarés. Les relances sont
enregistrées manuellement, sans envoi email, et ne constituent pas une
signature électronique.

### Conclusion de direction

Prioriser d'abord la **fiabilité du processus et la visibilité du travail en
attente**, plutôt que d'ajouter immédiatement de nombreuses fonctions :

1. sécuriser les transitions de statut et permettre la reprise après échec ;
2. rendre les restitutions/offboardings exhaustifs et gérables ;
3. donner aux équipes une file d'actions à traiter et des indicateurs métier
   fiables ;
4. réduire la ressaisie via une source RH/IT approuvée, après validation de
   l'intégration ;
5. clarifier la preuve de signature et l'approbation attendue.

## 2. Parcours actuellement couverts

| Parcours | Fonctionnement présent | Limite métier à clarifier |
| --- | --- | --- |
| **Affectation** | Recherche de l'employé et sélection possible d'équipements depuis les providers ; création d'un snapshot et génération PDF. | Le rapprochement stock/disponibilité et le provider Jira live restent à valider. |
| **Décharge / restitution** | Chaque ligne peut être marquée restituée ou non restituée ; état et motif d'exception capturés. | L'exhaustivité repose sur le résultat de recherche externe au moment de l'opération ; aucune synchro d'inventaire n'est faite. |
| **Offboarding** | Chargement des biens attribués via Jira, checklist par objet ; perte, panne, dégât ou non-retour demandent motif et approbation IT Manager avant archivage. | La couverture live dépend du connecteur Jira et du mapping Entra/Jira ; le mode mock ne garantit pas l'exhaustivité de production. |
| **Remplacement** | Sélection possible des objets Jira pour l'ancien et le nouveau matériel, motif obligatoire. | Aucune mise à jour Jira/CMDB ; l'ancien matériel nécessite toujours un traitement aval séparé. |
| **Signature** | Scan depuis PC/mobile ; nom, qualité et date déclarés enregistrés avec le fichier et l'audit. | Ce n'est pas une signature électronique et l'identité déclarée n'est pas vérifiée électroniquement. |
| **Archivage / annulation** | Un document signé peut être archivé ; un document non archivé peut être annulé avec un motif. | Aucun workflow de correction contrôlée d'un document finalisé, de réémission ou de remplacement de document. |
| **Recherche / historique** | Historique global des transitions avec acteur, date et note ; détail des documents. | L'historique reste limité aux transitions de statut, sans recherche ni filtres métier avancés. |
| **File de travail** | File calculée pour reprise PDF, suivi de signature, vérification/archivage et approbation d'exception ; échéances avec indicateur de retard. | Les relances sont saisies après envoi hors application ; aucun email/SMS ni assignation de tâche n'est encore automatisé. |

## 3. Points de vigilance métier

### 3.1 Cycle de vie : transitions de statut trop libres

Les opérations « imprimé » et « en attente de signature » valident désormais
leur statut source ; la mutation et son historique sont protégés par
compare-and-set dans une transaction. Les statuts terminaux ne sont pas
réouverts par ces actions.

**Risque résiduel :** la matrice métier exacte (dont exceptions de réouverture)
reste à valider. La matrice actuellement implémentée est :

```text
GENERATED -> PRINTED -> WAITING_SIGNATURE -> SIGNED -> ARCHIVED
     \             \             \
      +-------------+-------------+-> CANCELLED (motif obligatoire)
```

Chaque transition vérifie atomiquement le statut de départ et journalise
l'acteur, l'horodatage et le motif éventuel.

### 3.2 Échec de génération PDF et reprise

La création enregistre le document avant la génération et le stockage du PDF.
Un brouillon garde maintenant son état de génération et son erreur
fonctionnelle ; l'action de reprise est proposée dans le détail et la file.
Une nouvelle soumission avec la même clé d'idempotence relance également une
génération échouée ou bloquée depuis plus de 15 minutes.

**Risque résiduel :** un échec de stockage peut laisser un fichier orphelin ;
les journaux serveur restent nécessaires à l'investigation technique.

### 3.3 Offboarding et exhaustivité du matériel

La checklist peut charger les équipements affectés par le provider Jira et
conserver l'identifiant externe. La liste reste manuelle si l'employé n'est
pas sélectionné dans l'annuaire ou si la source externe n'est pas disponible.

**Risque :** équipement oublié, collaborateur clôturé alors qu'un matériel
reste à récupérer, ou déclaration erronée de restitution complète.

Les exceptions nécessitent maintenant un motif et une approbation IT Manager
et bloquent l'archivage tant qu'elles restent en attente. Le provider Jira live
est encore un stub : en production, la checklist n'est exhaustive que si la
source Assets, les attributs et le mapping Entra/Jira sont validés.

### 3.4 Preuve de signature et responsabilité

Le parcours reçoit toujours un scan. Il enregistre désormais le nom, la
qualité et la date déclarés, distincts du compte qui téléverse, sans
authentifier le signataire.

**À décider avec le métier/juridique :**

- le collaborateur, le technicien, le manager ou plusieurs personnes doivent-ils
  signer ?
- quelle date fait foi : signature manuscrite, réception du scan ou validation
  par l'IT ?
- un rejet ou un document illisible doit-il renvoyer le dossier en correction ?
- quelle durée de conservation et quelle valeur probante sont attendues ?

**Améliorations restantes :** contrôle de lisibilité, statut « signature
refusée / à corriger », reçu de dépôt et, si approuvé, intégration ultérieure
d'un prestataire de signature électronique.

### 3.5 Indicateurs : définir le sens métier avant d'optimiser

Le tableau de bord affiche « Générés aujourd'hui », mais le calcul examiné
compte les documents par `createdAt`. Un document créé aujourd'hui dont le PDF
échoue peut donc être inclus.

Définir un dictionnaire de métriques, avec formule, source, période et
propriétaire métier. Indicateurs proposés :

- documents créés et PDF réellement générés aujourd'hui ;
- documents en attente de signature, avec ancienneté ;
- taux signé dans le délai cible ;
- retours incomplets et équipements non restitués ;
- documents annulés/corrigés et principales causes ;
- délai médian de traitement par type d'opération ;
- générations PDF échouées et uploads à reprendre.

## 4. Recommandations d'optimisation métier

### Évolutions réalisées dans le projet

La première vague a livré les transitions contrôlées, la reprise PDF, la
checklist et l'approbation d'exceptions, la file « À traiter », les relances
manuelles, l'historique global, la collecte de preuve déclarative et la
recherche des collaborateurs/équipements via les providers configurés.

### Quick wins restants

1. **Tâches affectées** : propriétaire, site, filtres, SLA et notifications
   effectives (aujourd'hui les relances sont enregistrées après une action
   effectuée hors application).
2. **Brouillon formulaire** : sauvegarde temporaire, avertissement avant
   fermeture et duplicata contrôlé.
3. **Référentiels guidés** : règles par catégorie pour numéro de série, Asset
   Tag, sites et motifs.
4. **Contrôle de lisibilité et correction** : refuser un scan illisible et
   émettre une nouvelle version liée sans altérer l'original.
5. **Historique enrichi** : filtres par employé/équipement, recherche,
   pagination et export autorisé.
6. **Numérotation explicite** : confirmer si l'année est celle de l'opération
   ou de création ; la séquence utilise l'année courante du serveur.

### Évolutions métier de phase 2

- **Remise/restitution en lot** : scanner plusieurs étiquettes code-barres ou
  QR depuis un téléphone ; rattacher chaque scan à la ligne du document.
- **Gestion des restitutions partielles** : plusieurs dates et plusieurs
  réceptionnaires, avec maintien des éléments restants dans la file
  d'offboarding.
- **Validation à deux niveaux configurable** : par exemple contrôle
  technicien puis approbation manager pour certains sites, valeurs ou
  exceptions.
- **Gestion des incidents/états aval** : matériel retourné vers stock,
  réparation, quarantaine, destruction ou perte, avec motif et responsable.
- **Rapports opérationnels** : volumes par site/type, délais, matériel non
  rendu, exceptions et tendance des motifs de remplacement.
- **Notifications** : au collaborateur/manager après émission, relance avant
  échéance, confirmation de réception et signalement d'un dossier incomplet.
- **Internationalisation contrôlée** : langue des formulaires/PDF et formats
  de date conformes aux pays réellement couverts.

### Évolutions structurantes — après validation des prérequis

- **Référentiel employé** : source RH ou annuaire validé, avec rapprochement
  non ambigu (matricule/identifiant) et snapshot conservé au document.
- **Intégration Jira Assets en lecture seule** : employés/actifs associés,
  attributs confirmés, recherche et préremplissage. Le live Jira n'étant pas
  implémenté, ne pas présenter les résultats mock comme inventaire réel.
- **Cycle de vie d'actif** : uniquement si le périmètre produit l'exige,
  définir une source maîtresse et des règles de synchronisation avant de
  transformer l'application documentaire en outil d'inventaire.
- **Signature électronique** : seulement après validation juridique,
  identification du signataire, horodatage, conservation et preuve.
- **Intégration RH/offboarding** : ouvrir automatiquement une checklist lors
  d'un départ, mais sans clôture automatique tant que les exceptions ne sont
  pas levées ou approuvées.

## 5. Proposition de parcours cible

### Affectation

1. Rechercher l'employé par matricule/annuaire, puis confirmer ses données.
2. Sélectionner ou scanner les équipements réellement remis.
3. Vérifier les identifiants et l'état de chaque équipement.
4. Prévisualiser le document et confirmer l'émission.
5. Remettre le PDF au collaborateur, collecter la signature et afficher le
   dossier jusqu'à réception/archivage.
6. Si une signature manque, conserver une tâche avec échéance et responsable.

### Décharge / offboarding

1. Ouvrir le dossier de départ et charger la liste des équipements connus.
2. Réconcilier chaque équipement, sans permettre une clôture « complète » si
   des éléments restent sans statut.
3. Traiter les pertes, dégâts et exceptions avec un motif.
4. Faire valider les exceptions selon la règle de l'organisation.
5. Émettre la décharge, recueillir les signatures, puis archiver.
6. Produire une synthèse finale : restitué, non restitué, exception approuvée.

### Remplacement

1. Identifier l'ancien équipement et son état réel.
2. Choisir le motif du remplacement.
3. Enregistrer le nouveau matériel et le destinataire.
4. Définir la destination de l'ancien équipement.
5. Émettre le document et suivre le retour de signature.

## 6. Indicateurs proposés

Avant de fixer des objectifs chiffrés, établir une mesure de référence sur
quelques semaines et valider les définitions avec les responsables métier.

| Indicateur | Définition de départ |
| --- | --- |
| Délai de création | Temps entre ouverture de l'opération et émission PDF |
| Délai de signature | Temps entre émission et réception/validation du document signé |
| Taux signé à temps | Documents signés dans le délai cible / documents soumis à signature |
| Taux d'exception offboarding | Dossiers avec au moins un équipement non restitué ou une exception |
| Taux de correction | Documents annulés ou réémis / documents émis |
| Taux de génération échouée | Émissions dont le PDF n'a pas pu être produit / tentatives |
| Taux de complétude | Documents avec les identifiants requis pour le type d'équipement |
| Charge en attente | Nombre de tâches de signature/correction échues par équipe/site |

## 7. Feuille de route conseillée

### Étape 1 — sécuriser le processus actuel

- matrice d'état et contrôle serveur des transitions ;
- reprise de génération et gestion explicite des brouillons incomplets ;
- correction du KPI « générés aujourd'hui » ;
- page « À traiter » et véritable historique ;
- règles métier documentées pour les champs obligatoires et les exceptions.

### Étape 2 — rendre l'offboarding opérable

- checklist de restitution, traitement partiel et motif d'exception ;
- suivi des dates/responsables/relances ;
- exports et rapports métier contrôlés ;
- tests d'acceptation avec agents IT, managers et RH.

### Étape 3 — réduire la ressaisie

- choisir la source maître employé/matériel ;
- valider les identifiants, permissions et champs de Jira/annuaire ;
- intégrer en lecture seule et mesurer les taux de rapprochement ;
- ajouter le scan d'étiquette et la réconciliation du parc si le besoin est
  confirmé.

### Étape 4 — étendre les preuves et intégrations

- décider la politique de signature et de conservation ;
- intégrer SSO, notification et éventuellement signature électronique ;
- définir les KPI/SLA de production et les revues périodiques.

## 8. Décisions à obtenir des parties prenantes

1. L'application reste-t-elle un **gestionnaire documentaire** ou doit-elle
   devenir le **registre de référence des équipements** ?
2. La source choisie est **Entra ID pour les employés** et **Jira Assets pour
   les équipements** ; valider le mapping des identités et activer les
   connecteurs live avec les administrateurs concernés.
3. Le système conserve un scan et le nom/qualité/date déclarés ; confirmer
   quelles signatures sont requises et la valeur probante attendue.
4. Un document peut-il être annulé après signature ou archivage ? Qui autorise
   une réouverture ?
5. Une décharge sans équipement est-elle permise ? Un retour partiel permet-il
   de clôturer le départ ?
6. Le numéro annuel reflète-t-il la date d'opération ou la date de création ?
7. Quels délais de signature et de restitution constituent les SLA ?
8. Quelles exceptions exigent l'approbation d'un manager ou RH ?
9. Quelle durée de conservation, quelles possibilités d'export et quelles
   règles s'appliquent aux documents signés ?

## Conclusion

La valeur métier actuelle est la standardisation et la traçabilité des
documents d'IT. La première vague a rendu le workflow pilotable en mode mock :
états cohérents, reprise PDF, checklist d'exceptions, file d'actions,
relances manuelles et preuves déclaratives.

La prochaine étape doit valider l'intégration Entra/Jira live et le mapping
des identités, puis définir les SLA, notifications réelles et règles de
conservation. L'intégration de signature électronique reste conditionnée à la
validation juridique de la valeur probante attendue.
