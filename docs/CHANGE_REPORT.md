# Change Report

**Project:** IT Asset Document Manager<br>
**Report date:** 29 December 2026<br>
**Scope:** Work performed in this chat, from repository analysis and README
creation through Docker startup and verification.

## Executive summary

The project was inspected and documented in a new comprehensive README. That
README was committed and pushed to GitHub. A Docker startup attempt exposed
missing storage implementation files and several runtime configuration
mismatches. Those issues were fixed locally, after which the API and web
application built, PostgreSQL migrations and development seed data were
applied, and the services were verified over HTTP.

The README commit is pushed. The follow-up Docker and storage changes are
currently present in the working tree but are **not committed or pushed**.

## Repository analysis and documentation

Inspected the project structure, workspace scripts, Docker configuration,
API modules and routes, Prisma schema/migrations/seed, environment validation,
frontend pages and API client, Jira provider status, PDF handling, and
existing project notes. Sensitive `.env` values were not included in output
or documentation.

Created [README.md](../README.md), covering:

- Application purpose, capabilities, architecture, and repository layout.
- Prisma data model and document workflows.
- Environment variables and local/Docker startup instructions.
- Development accounts and role permissions.
- Main API routes and frontend pages.
- PDF assets, build/test commands, security notes, known limitations, and
  troubleshooting.

The README was committed and pushed:

- **Commit:** `d797025300a3fa63db8a7e830601adcb314eb0a6`
- **Message:** `docs: add comprehensive project README`
- **Branch:** `main`
- **Remote:** `origin`

## Docker startup and fixes

The first Docker build failed because API modules imported
`StorageModule` and `IStorageProvider`, but `apps/api/src/storage` did not
exist. After adding the storage implementation, the next startup attempt
revealed that the API container pointed to the wrong compiled entrypoint.
The web container also inherited the API's port from the root `.env`.

Implemented these fixes:

1. Added a local storage provider with `save`, `read`, and `delete`
   operations, path containment checks, and a not-found response for missing
   files.
2. Added the storage-provider interface and Nest module. Selecting a
   non-implemented storage backend now fails explicitly instead of silently
   using local storage.
3. Added focused tests for file persistence, path traversal rejection, and
   missing files.
4. Corrected the API Docker command and API production start scripts to use
   Nest's actual output path, `dist/src/main.js`.
5. Configured Compose to use the persistent API storage volume and set
   production runtime mode for API and web.
6. Set the web container port explicitly to `3000`, avoiding the inherited
   `.env` API port.
7. Corrected `.gitignore`: the prior broad `storage/` pattern also ignored
   API source code under `apps/api/src/storage`. The rule now ignores only
   the root storage directory and runtime API storage directory.
8. Updated the README's storage limitations and troubleshooting sections to
   match the implementation.
9. Compared the supplied local-development `.env` with Docker Compose, removed
   the root `.env` from the web container to avoid passing backend settings
   and secrets to Next.js, and documented the container-specific hostnames,
   ports, storage path, and production mode.

## Files changed

### Added

- `apps/api/src/storage/storage-provider.interface.ts`
- `apps/api/src/storage/local-storage.provider.ts`
- `apps/api/src/storage/storage.module.ts`
- `apps/api/src/storage/local-storage.provider.spec.ts`
- `docs/CHANGE_REPORT.md` (this report)

### Updated

- `.gitignore`
- `README.md`
- `apps/api/package.json`
- `docker-compose.yml`
- `docker/Dockerfile.api`

## Verification

- `docker compose config --quiet` passed.
- Docker Engine was available during the initial build and startup. On
  30 December 2026, the Docker Desktop CLI was present but the Linux engine
  pipe was unavailable, so the final Compose environment-scope change could
  not be relaunched during this follow-up.
- API and web Docker images built successfully.
- All three Compose containers are running:
  - Web: `http://localhost:3000`
  - API: `http://localhost:3001`
  - PostgreSQL: host port `5433` (container port `5432`), healthy.
- `GET http://localhost:3000/login` returned HTTP 200.
- API login succeeded using a seeded development account.
- Authenticated `GET /documents` returned two seeded documents.
- All three Prisma migrations were applied successfully.
- Development users and sample documents were seeded.
- API Jest suite passed: **12 suites, 107 tests**.
- Focused lint for the new storage files passed.

The repository-wide API lint was also attempted without applying fixes. It
reported existing CRLF/Prettier line-ending violations across the project;
those unrelated files were not mass-reformatted.

The API dependency installation reported **48 npm audit findings** (3 low,
19 moderate, 23 high, 3 critical). No dependency upgrades or audit fixes were
made as part of this work.

## Git status and next steps

At the time of this report:

- `main` is synchronized with `origin/main` at the README commit above.
- The five updated files and four storage implementation files listed above
  are local changes and have not been committed or pushed.
- The last confirmed running state had API, web, and PostgreSQL containers
  healthy. A later Docker check could not connect to the Docker Desktop Linux
  engine, so the current container state could not be verified.
- To stop the services while preserving their volumes, run:

  ```powershell
  docker compose down
  ```

The seeded login is for development only; change the development password
before exposing the application beyond a local development environment.
