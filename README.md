# IT Asset Document Manager

Application interne de gestion documentaire pour les opérations sur le parc
informatique : affectations, décharges/offboarding et remplacements de
matériel.

Le dépôt contient une application web **Next.js 14** et une API **NestJS 10**
s'appuyant sur **PostgreSQL 16** via **Prisma 5**.

## Fonctionnalités

- Création des documents d'affectation, de décharge et de remplacement.
- Recherche des employés depuis Entra ID (mode live configurable) et recherche
  des équipements dans Jira Assets ; mode mock pour le développement.
- Saisie manuelle de secours ; les documents conservent les identifiants de
  référence et les snapshots utilisés lors de leur création.
- Conservation des informations sous forme de snapshots au moment de la création.
- Génération PDF avec Puppeteer/Chromium, QR code et identité de l'entreprise.
- Suivi des statuts `DRAFT`, `GENERATED`, `PRINTED`, `WAITING_SIGNATURE`,
  `SIGNED`, `ARCHIVED` et `CANCELLED`, avec transitions contrôlées et atomiques.
- Reprise explicite d'une génération PDF échouée, y compris à la resoumission
  avec la même clé d'idempotence.
- Checklist d'offboarding avec résultats partiels, motifs d'exception et
  approbation IT Manager avant archivage.
- File « À traiter », échéances de signature, relances manuelles traçables et
  page d'historique opérationnel.
- Upload de documents signés depuis un ordinateur.
- Upload mobile temporaire depuis un QR code à usage unique.
- Conservation du nom/qualité/date déclarés du signataire ; ces champs ne sont
  pas une signature électronique ni une vérification d'identité.
- Vérification publique d'un document via son jeton QR.
- Tableau de bord, recherche, filtres et historique.
- Administration locale des utilisateurs et des rôles.
- Journal d'audit append-only.
- Provider Jira Assets mock/live : mode `live` reste un stub tant que les
  paramètres et permissions Atlassian n'ont pas été validés.

## Architecture

The complete system context, end-to-end business workflow and document
lifecycle diagrams are available as PlantUML source in
[docs/PROJECT_WORKFLOW.puml](./docs/PROJECT_WORKFLOW.puml).

```text
Navigateur
    |
    | HTTP/JSON + JWT
    v
Next.js 14 :3000
    |
    v
NestJS 10 :3001
    |
    +--> Prisma -> PostgreSQL :5433
    +--> Stockage documentaire
    +--> Puppeteer / Chromium
    +--> Provider Jira mock/live
```

### Backend

- NestJS 10 : API REST, validation, guards, contrôle des rôles.
- Prisma 5 : schéma, migrations et accès PostgreSQL.
- Passport/JWT : authentification locale.
- Puppeteer : génération des PDF.
- pdf-lib : manipulation des PDF.
- QR Code : liens de vérification et d'upload mobile.
- Helmet : sécurité HTTP.
- Throttler : limitation globale des requêtes.
- bcrypt : hachage des mots de passe locaux.

### Frontend

- Next.js 14 avec App Router.
- React 18.
- TypeScript 5.
- Tailwind CSS 3.
- JWT stocké dans `localStorage`.
- Client HTTP centralisé dans `apps/web/lib/api-client.ts`.

## Structure du projet

```text
.
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── migrations/
│   │   │   ├── schema.prisma
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── audit/
│   │   │   ├── auth/
│   │   │   ├── dashboard/
│   │   │   ├── documents/
│   │   │   ├── employees/
│   │   │   ├── jira/
│   │   │   ├── mobile-upload/
│   │   │   ├── numbering/
│   │   │   ├── pdf/
│   │   │   ├── prisma/
│   │   │   ├── settings/
│   │   │   └── users/
│   │   └── test/
│   └── web/
│       ├── app/
│       ├── components/
│       └── lib/
├── docker/
│   ├── Dockerfile.api
│   └── Dockerfile.web
├── docs/
│   ├── jira-investigation.md
│   └── SOURCES_DE_REFERENCE.md
├── docker-compose.yml
├── package.json
└── package-lock.json
```

## Modèle de données

Prisma conserve les références nécessaires aux documents et des snapshots
historiques. Entra ID est la source de référence des collaborateurs et Jira
Assets celle des équipements ; l'ensemble de l'inventaire externe ne doit pas
être dupliqué dans PostgreSQL. Le connecteur Jira live n'est pas encore
implémenté.

Tables principales :

| Table | Rôle |
| --- | --- |
| `users` | Comptes locaux ou Entra, rôles et activation |
| `employee_references` | Références employés légères provenant de Jira |
| `documents` | Documents et snapshots employés |
| `document_items` | Équipements associés à chaque document |
| `signed_files` | Ancien stockage append-only des scans signés |
| `document_status_history` | Historique des changements de statut |
| `document_sequences` | Numérotation atomique par type et année |
| `audit_logs` | Journal d'audit append-only |
| `application_settings` | Paramètres applicatifs non sensibles |
| `document_files` | Généralisations des fichiers PDF, signés et autres |
| `mobile_upload_tokens` | Tokens temporaires d'upload mobile |
| `document_reminders` | Relances de signature enregistrées manuellement |

## Prérequis

- Node.js 20
- npm
- Docker Desktop ou Docker Engine avec Compose
- PostgreSQL 16 (pour un démarrage sans Docker)
- Chromium/Puppeteer pour les PDF hors Docker

## Configuration

Les variables sont chargées par l'API depuis `.env`. Le fichier `.env` est
ignoré par Git et ne doit jamais contenir de secrets versionnés.

Variables obligatoires reconnues par la validation au démarrage :

| Variable | Description |
| --- | --- |
| `NODE_ENV` | `development`, `test` ou `production` |
| `PORT` | Port du backend, généralement `3001` |
| `APP_URL` | URL publique du backend |
| `WEB_URL` | Origine autorisée du frontend |
| `DATABASE_URL` | URL PostgreSQL Prisma |
| `AUTH_MODE` | `local` ou `entra` |
| `JWT_SECRET` | Secret de signature des JWT |
| `JIRA_MODE` | `mock` ou `live` (live actuellement non implémenté) |
| `EMPLOYEE_DIRECTORY_MODE` | `mock` ou `entra` |
| `STORAGE_PROVIDER` | Utiliser `local` ; les providers SharePoint/S3 ne sont pas implémentés |
| `EMAIL_MODE` | `disabled`, `mock` ou `live` |

Variables optionnelles :

| Variable | Valeur de repli |
| --- | --- |
| `JWT_EXPIRES_IN` | `8h` |
| `STORAGE_LOCAL_PATH` | `./storage` |
| `RATE_LIMIT_TTL` | `60` secondes |
| `RATE_LIMIT_MAX` | `100` requêtes |
| `APP_PUBLIC_LOCAL_URL` | Aucun |
| `MOBILE_UPLOAD_TOKEN_TTL_MINUTES` | `20` |
| `MOBILE_UPLOAD_MAX_FILE_SIZE_MB` | `20` |

Variables d'intégration :

- Entra ID : `EMPLOYEE_DIRECTORY_MODE=entra`,
  `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` et la permission
  applicative Microsoft Graph `User.Read.All` approuvée par l'administrateur.
- Jira : `JIRA_BASE_URL`, `JIRA_CLOUD_ID`, `JIRA_ASSETS_WORKSPACE_ID`,
  `JIRA_ASSETS_SCHEMA_ID`, `JIRA_ASSETS_OBJECT_TYPE_ID`,
  `JIRA_OAUTH_CLIENT_ID`, `JIRA_OAUTH_CLIENT_SECRET`, `JIRA_API_TOKEN`,
  `JIRA_EMAIL`.
- Email : `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASSWORD`.
- Frontend : `NEXT_PUBLIC_API_URL`.

Le mode `entra` échoue au démarrage si l'un des trois identifiants Entra est
absent. Les relances n'envoient pas d'email : elles enregistrent une action
effectuée hors application. Voir [les sources de référence](docs/SOURCES_DE_REFERENCE.md)
et [l'investigation Jira](docs/jira-investigation.md) pour les prérequis et
limites.

Exemple minimal de développement :

```env
NODE_ENV=development
PORT=3001
APP_URL=http://localhost:3001
WEB_URL=http://localhost:3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/it_asset_doc_manager?schema=public
AUTH_MODE=local
JWT_SECRET=<secret-long-et-aleatoire>
JWT_EXPIRES_IN=8h
JIRA_MODE=mock
STORAGE_PROVIDER=local
STORAGE_LOCAL_PATH=./storage
EMAIL_MODE=disabled
RATE_LIMIT_TTL=60
RATE_LIMIT_MAX=100
APP_PUBLIC_LOCAL_URL=http://localhost:3001
MOBILE_UPLOAD_TOKEN_TTL_MINUTES=20
MOBILE_UPLOAD_MAX_FILE_SIZE_MB=20
NEXT_PUBLIC_API_URL=http://localhost:3001
```

## Démarrage avec Docker Compose

Depuis la racine :

```powershell
docker compose up --build
```

Services démarrés :

| Service | Adresse |
| --- | --- |
| Frontend | http://localhost:3000 |
| API | http://localhost:3001 |
| PostgreSQL | localhost:5433 |

Docker utilise les volumes persistants `postgres_data` et `api_storage`.

Compose adapte les paramètres locaux pour le réseau Docker :

- l'API utilise `postgres:5432` pour joindre PostgreSQL depuis le réseau
  Compose ; les outils lancés sur l'hôte utilisent `localhost:5433` ;
- l'API utilise le port `3001` et le chemin de stockage monté sur `api_storage` ;
- le frontend utilise le port `3000` et reçoit seulement son URL d'API, pas
  les variables backend ni les secrets de `.env` ;
- les conteneurs tournent avec `NODE_ENV=production`, tandis que le `.env`
  racine conserve les paramètres du développement local.

Après le premier démarrage :

```powershell
docker compose exec api npm run prisma:deploy --workspace=apps/api
docker compose exec api npm run prisma:seed --workspace=apps/api
```

Arrêter les services :

```powershell
docker compose down
```

Supprimer également les données locales :

```powershell
docker compose down -v
```

## Démarrage local sans Docker pour l'application

### 1. Installer les dépendances

```powershell
npm install
```

### 2. Démarrer PostgreSQL

```powershell
docker compose up -d postgres
```

Le port local est `5433` pour éviter les conflits avec une installation locale
sur `5432`.

### 3. Générer Prisma et appliquer la base

```powershell
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

Pour appliquer uniquement les migrations déjà présentes :

```powershell
npm run prisma:deploy --workspace=apps/api
```

### 4. Démarrer l'API

```powershell
npm run dev:api
```

### 5. Démarrer le frontend

Dans un autre terminal :

```powershell
npm run dev:web
```

## Comptes de développement

Le seed crée quatre comptes locaux. Tous utilisent `ChangeMe123!` :

| Email | Rôle |
| --- | --- |
| `admin@it-asset.local` | `ADMIN` |
| `manager@it-asset.local` | `IT_MANAGER` |
| `agent@it-asset.local` | `IT_AGENT` |
| `viewer@it-asset.local` | `VIEWER` |

Ces identifiants sont réservés au développement. Changez ou désactivez ces
comptes dans tout environnement exposé.

Le seed crée aussi les exemples `AFF-2026-000001` et `DECH-2026-000001`.

## Rôles et permissions

| Fonction | ADMIN | IT_MANAGER | IT_AGENT | VIEWER |
| --- | :---: | :---: | :---: | :---: |
| Voir le tableau de bord | Oui | Oui | Oui | Oui |
| Voir les documents | Oui | Oui | Oui | Oui |
| Voir les employés | Oui | Oui | Oui | Oui |
| Créer un document | Oui | Oui | Oui | Non |
| Marquer imprimé | Oui | Oui | Oui | Non |
| Marquer en attente de signature | Oui | Oui | Oui | Non |
| Archiver | Oui | Oui | Oui | Non |
| Annuler | Oui | Oui | Non | Non |
| Administrer les utilisateurs | Oui | Non | Non | Non |
| Modifier les paramètres | Oui | Non | Non | Non |

## Principaux workflows

### Affectation

Sélection ou saisie de l'employé, ajout des équipements, déclaration de la
date et des commentaires, création atomique du document et génération du PDF.

### Décharge

Inclut la variante Offboarding. Chaque équipement peut avoir un état de retour
`BON_ETAT`, `EN_PANNE`, `ENDOMMAGE`, `PERDU`, `MANQUANT` ou `AUTRE`.
`MANQUANT` reste accepté uniquement pour les anciens documents.

### Remplacement

Permet de saisir la raison du remplacement et les anciens équipements
remplacés avec marque, modèle, numéro d'inventaire et numéro de série.

### Upload signé

Le fichier est validé côté backend, stocké avec son checksum SHA-256 et associé
au document.

### Upload mobile

Le technicien crée un lien temporaire pour un document. Le backend conserve
uniquement le hash du token aléatoire. Le token expire après la durée
configurée et peut être utilisé selon les règles d'un usage unique.

## Routes API principales

Toutes les routes sont directement préfixées par leur contrôleur NestJS.
Sauf les routes publiques, les endpoints nécessitent un JWT.

| Groupe | Routes |
| --- | --- |
| Authentification | `POST /auth/login` |
| Tableau de bord | `GET /dashboard/stats` |
| Employés | `GET /employees`, `GET /employees/:id`, `GET /employees/:id/assets`, `GET /employees/:id/documents` |
| Documents | `POST /documents/affectation`, `POST /documents/decharge`, `POST /documents/remplacement`, `GET /documents`, `GET /documents/:id`, `GET /documents/:id/download`, `PATCH /documents/:id/printed`, `PATCH /documents/:id/waiting-signature`, `PATCH /documents/:id/archive`, `PATCH /documents/:id/cancel`, `POST /documents/:id/signed-file` |
| Upload mobile | `POST /documents/:id/mobile-upload-link`, `GET /mobile-upload/:token`, `POST /mobile-upload/:token` |
| Vérification | `GET /documents/verify/:qrToken` |
| Utilisateurs | `GET /users`, `POST /users`, `PATCH /users/:id`, `PATCH /users/:id/password`, `DELETE /users/:id` |
| Paramètres | `GET /settings/documents/engagement-texts`, `PUT /settings/documents/engagement-texts/:key`, `GET /settings/company-identity`, `PUT /settings/company-identity`, `GET /settings/company-logo`, `POST /settings/company-logo`, `DELETE /settings/company-logo` |

## Frontend

Pages principales :

- `/login`
- `/dashboard`
- `/employees`
- `/employees/[id]`
- `/operations/new`
- `/operations/new/affectation`
- `/operations/new/decharge`
- `/operations/new/remplacement`
- `/documents`
- `/documents/[id]`
- `/history`
- `/admin`
- `/mobile-upload/[token]`

Le token est enregistré sous `accessToken` dans `localStorage` et l'utilisateur
sous `user`. Une réponse 401 sur une route non publique purge ces données et
redirige vers la connexion.

## Génération PDF

Les modèles HTML sont dans `apps/api/src/pdf/templates`. Les ressources sont
dans `apps/api/src/pdf/assets`.

Le logo peut être nommé `logo.png`, `logo.svg`, `logo.jpg` ou `logo.webp`.
La recherche utilise cet ordre de priorité. Consultez
`apps/api/src/pdf/assets/README.md` pour les recommandations graphiques.

Dans Docker, Puppeteer utilise `/usr/bin/chromium`. Le Dockerfile API installe
également les dépendances système nécessaires à Chromium.

## Build et tests

Depuis la racine :

| Commande | Description |
| --- | --- |
| `npm run dev:api` | API NestJS en mode watch |
| `npm run dev:web` | Frontend Next.js en développement |
| `npm run build:api` | Build de l'API |
| `npm run build:web` | Build du frontend |
| `npm run build` | Build complet |
| `npm run lint:api` | Lint API avec corrections |
| `npm run lint:web` | Lint Next.js |
| `npm run test:api` | Tests unitaires Jest |
| `npm run prisma:generate` | Génération du client Prisma |
| `npm run prisma:migrate` | Création/mise à jour des migrations |
| `npm run prisma:seed` | Données de développement |

Depuis `apps/api` :

| Commande | Description |
| --- | --- |
| `npm run test` | Tests Jest |
| `npm run test:cov` | Couverture Jest |
| `npm run test:e2e` | Tests e2e |
| `npm run prisma:deploy` | Application des migrations |

Tests présents notamment pour les documents, fichiers signés, numérotation,
tokens mobile, PDF, rôles, utilisateurs, paramètres et provider Jira mock.

## État actuel et limitations

### Jira

`JIRA_MODE=mock` est le mode prévu pour le développement. Les données sont
fictives.

Le provider live est un stub. Il doit rester désactivé jusqu'à confirmation
avec l'administrateur Atlassian des identifiants, attributs, méthodes
d'authentification et autorisations. Voir
[docs/jira-investigation.md](docs/jira-investigation.md).

### Authentification

Le mode `local` est implémenté. Microsoft Entra ID est préparé dans le schéma
et les variables d'environnement, mais le flux SSO n'est pas terminé dans le
MVP.

### Email

Le mode email n'est pas actif au MVP. Conservez `EMAIL_MODE=disabled`.

### Stockage

Le provider local implémente `save`, `read` et `delete` sous
`STORAGE_LOCAL_PATH`. Dans Docker Compose, ce chemin est configuré dans le
volume persistant `api_storage`. SharePoint et S3 sont des options réservées
pour une intégration future ; sélectionner ces valeurs fait échouer le
démarrage explicitement.

## Sécurité

- Ne jamais committer `.env`, clés JWT, secrets Jira ou mots de passe SMTP.
- Utiliser un `JWT_SECRET` long, aléatoire et différent en production.
- Remplacer le mot de passe du seed.
- N'exposer pas PostgreSQL publiquement.
- Monter `STORAGE_LOCAL_PATH` ou `api_storage` sur un emplacement sauvegardé.
- Sauvegarder les volumes PostgreSQL et de stockage.
- Garder `JIRA_MODE=mock` jusqu'à une validation officielle.
- Conserver les fichiers signés et les PDF hors du dépôt Git.
- Surveiller `audit_logs`.

## Dépannage

### PostgreSQL inaccessible

```powershell
docker compose ps
docker compose logs postgres
```

En mode local, `DATABASE_URL` doit utiliser le port `5433` défini dans
`docker-compose.yml`.

### Erreur Prisma

```powershell
npm run prisma:generate
npm run prisma:migrate
```

### PDF absent ou génération en échec

- Vérifier Chromium.
- Dans Docker, vérifier les variables Puppeteer.
- Vérifier les ressources `apps/api/src/pdf/assets`.
- Lire les logs NestJS.

### Redirection permanente vers `/login`

Le JWT peut être expiré ou absent. Se reconnecter ou supprimer les clés
`accessToken` et `user` dans le `localStorage` du navigateur.

### Erreur CORS

`WEB_URL` doit correspondre exactement à l'origine du frontend, par exemple
`http://localhost:3000`.

### Erreur liée au stockage

Vérifier que `STORAGE_PROVIDER=local`, que `STORAGE_LOCAL_PATH` est accessible
en écriture et que le volume `api_storage` est monté dans Docker Compose.