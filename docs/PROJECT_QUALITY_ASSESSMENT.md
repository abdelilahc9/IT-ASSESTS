# Project Quality Assessment

**Project:** IT Asset Document Manager<br>
**Assessment date:** 30 December 2026<br>
**Perspective:** Technical lead / delivery and software-quality review<br>
**Assessment type:** Repository-based, limited evidence review; not a formal
certification or penetration test.

## Executive assessment

The project is a credible MVP foundation for internal IT asset-document
workflows. Its strongest areas are clear domain boundaries, immutable
document snapshots, server-side role checks, validation, PDF/file handling,
audit-oriented design, and useful API unit tests.

**Recommendation: do not treat the current repository as production-ready.**
It can be used for controlled development or a limited internal pilot after
secrets and Docker exposure are corrected. Production deployment should wait
for stronger upload resource limits, production identity and secrets
management, automated release checks, end-to-end verification, and tested
backup/restore procedures.

The implementation shows **partial alignment** with the ISO/IEC 25010 product
quality model. There is not enough operational, measurable, or organizational
evidence to claim conformity or certification.

## Scope and method

### Standards and evaluation approach

The review uses:

- **ISO/IEC 25010** as the product-quality model: functional suitability,
  performance efficiency, compatibility, interaction capability,
  reliability, security, maintainability, flexibility, and safety.
- **ISO/IEC 25023** as a reference for measurable quality indicators. No
  performance, availability, or maintainability targets were supplied, so
  those characteristics cannot be scored quantitatively.
- **ISO/IEC 25040** as a high-level evaluation process: define scope and
  evidence, inspect the product and its verification artifacts, record gaps,
  and recommend acceptance criteria.

This is a code/configuration review plus the build and test results available
from this work. It is not a formal audit of organizational processes, a live
production deployment, a penetration test, a privacy impact assessment, or a
review of user acceptance.

### Evidence examined

- Monorepo manifests, application modules, selected API controllers and
  services, DTO validation, authentication and authorization, storage,
  uploads, Prisma schema/migrations/seed, frontend API/session handling,
  Dockerfiles, Compose configuration, README and project notes.
- Docker image builds and Compose startup performed earlier in this session.
- API suite: **12 suites / 107 tests passed**; focused lint for the added
  storage implementation passed.
- Compose configuration validation passed after the Docker environment
  adjustments.
- Current environment check: Docker CLI is installed, but the Docker Desktop
  Linux engine is unavailable, so a fresh container run was not possible at
  assessment time.

## Product overview

The system is a Next.js web application backed by a NestJS REST API, Prisma,
and PostgreSQL. Its core purpose is producing and maintaining
equipment-assignment, equipment-return/offboarding, and replacement
documents. The API generates PDFs and verification QR codes, accepts signed
documents from desktop and mobile workflows, manages users and roles, and
records audit events.

The MVP uses manual entry and a mock Jira provider. Live Jira, Entra ID SSO,
email delivery, and non-local storage backends are not implemented. This is an
important scope boundary: the present implementation is a document workflow,
not a live inventory synchronization platform.

## SWOT analysis

### Strengths

- **Domain-specific model:** document types, statuses, replacement/return
  conditions, sequences, audit records, file metadata, and mobile-upload
  tokens are represented explicitly.
- **Historical integrity by design:** employee and asset snapshots preserve
  what was recorded when a document was issued, even if source data later
  changes.
- **Useful access controls:** JWT validation and role guards run globally;
  user-management and settings routes explicitly declare administrator
  access.
- **Input and file controls:** DTO validation rejects undeclared properties;
  signed files and logos are checked using content signatures, not just
  client-supplied names or MIME types.
- **Mobile-link design:** upload tokens have high entropy, are stored hashed,
  expire, and are consumed atomically for one-time use.
- **Operationally useful audit intent:** significant actions are recorded,
  and service tests cover several important failure and edge cases.
- **Runnable stack:** API and web Docker builds succeeded after fixing the
  missing storage implementation and API entrypoint; migrations and
  development seed data worked in the earlier live container run.
- **Clear integration restraint:** the live Jira connector is explicitly
  blocked pending verified Atlassian credentials and schema information,
  rather than fabricating live behavior.

### Weaknesses

- **Production security gap in the sample Compose setup:** PostgreSQL uses
  static `postgres` credentials and publishes its port on all host
  interfaces. This is acceptable only for a controlled local environment.
- **Mobile-upload resource exposure:** `FilesInterceptor` limits count but
  does not set Multer file-size limits. Per-file size checks happen later in
  the service, after multipart files have been received into memory.
- **Development identity is the implemented identity:** Entra ID is not
  implemented; local JWT authentication and localStorage token persistence
  are unsuitable defaults for enterprise production without a security
  decision and hardening.
- **Configuration drift:** rate-limit variables are validated but the
  Throttler module uses fixed values. `STORAGE_PROVIDER` accepts
  `sharepoint`/`s3` during environment validation even though the storage
  module rejects them at startup.
- **Thin automated quality evidence:** API unit tests exist, but no
  end-to-end test files, frontend test suite, CI workflow, coverage gate,
  browser matrix, or load-test evidence was found in the repository.
- **Deployment maturity is incomplete:** Compose has a PostgreSQL
  healthcheck but no API/web readiness healthchecks. Migration and seed
  execution are separate manual commands; seeding must remain development
  only.
- **Audit immutability is not absolute:** application logic preserves audit
  rows, but deleting a user detaches the row by updating its `userId`.
  Append-only behavior is not enforced at the database boundary.
- **Dependency hygiene requires action:** the Docker install reported 48 npm
  audit findings (3 low, 19 moderate, 23 high, 3 critical) at build time.
  They need current, package-specific triage rather than an automatic
  breaking upgrade.
- **Quality targets are unspecified:** there are no stated uptime, latency,
  concurrency, backup recovery, accessibility, or support objectives.

### Opportunities

- Deliver a secure, auditable document workflow for IT operations before
  investing in live asset-system integration.
- Integrate enterprise identity (Entra ID or the organization's approved
  identity provider) and centrally managed secrets.
- Add robust CI with reproducible install, type/build checks, tests,
  dependency scanning, container scanning, and migration validation.
- Turn the existing unit-tested business rules into tested end-to-end
  workflows, including PDF generation, signing, mobile upload, and archival.
- Add objective acceptance measures: response-time percentiles, PDF
  generation time, upload limits, availability, backup RPO/RTO, and defect
  escape rate.
- Add accessibility and cross-device checks for the dashboard and mobile
  upload flow.
- Implement live Jira read access only after the documented schema,
  authorization, and data-mapping investigation is approved.
- Establish storage retention and restoration practices for signed documents,
  generated PDFs, logos, and PostgreSQL.

### Threats

- Accidental exposure of the database or use of default credentials outside a
  developer workstation.
- Oversized or concurrent mobile uploads exhausting API memory or causing
  service unavailability.
- XSS or malicious browser extensions stealing JWTs stored in localStorage.
- Loss, corruption, or unauthorized disclosure of signed documents if
  persistent volumes are not backed up and access-controlled.
- Use of development seed credentials or a known/reused development signing
  secret in an exposed environment.
- Supply-chain vulnerabilities in dependencies and container base images.
- User confusion if mock Jira data is mistaken for live inventory, or if
  incomplete Entra/email integrations are assumed to be available.
- Changes to Jira Assets, document rules, legal text, or retention
  expectations without regression tests and business-owner approval.

## ISO/IEC 25010 characteristic assessment

Ratings are evidence-based maturity judgments, not compliance scores:

- **Partial:** useful design or implementation exists, but important
  verification or controls are missing.
- **Weak evidence:** implementation is incomplete or no relevant evidence
  was found.
- **Not assessed:** outside the evidence available in this repository review.

| Characteristic | Assessment | Evidence and principal gaps |
| --- | --- | --- |
| **Functional suitability** | **Partial / promising** | Three document workflows, document states, numbering, snapshots, PDF generation, audit, users, and mobile upload are implemented. Jira is mock/manual in the MVP; no business acceptance criteria or end-to-end proof of all complete workflows was found. |
| **Performance efficiency** | **Weak evidence** | No load, latency, concurrency, or resource targets/tests. Puppeteer is resource-intensive. Mobile uploads are buffered before configured per-file checks, and global request limits are fixed rather than tuned by endpoint. |
| **Compatibility** | **Partial** | Docker Compose, PostgreSQL, Node, and browser-facing web/API components are defined. No browser/device compatibility matrix or CI matrix was found. Production deployment topology, TLS termination, and externally reachable mobile URLs are not established. |
| **Interaction capability** | **Partial / weak evidence** | The app has a dashboard, forms/wizards, document pages, and mobile upload flow. No accessibility standard target, automated accessibility checks, usability study, or supported-browser test evidence was found. |
| **Reliability** | **Partial** | Atomic numbering/idempotency patterns, transactions, expiring one-use upload tokens, database healthcheck, and focused unit tests help. Missing API/web healthchecks, automated migrations/release orchestration, backup/restore evidence, and failure/retry tests remain. A mobile upload token is consumed before storage and database completion, so a downstream failure can burn the link. |
| **Security** | **Partial; production blockers** | Helmet, JWT, RBAC, password hashing, DTO whitelisting, magic-byte validation, audit events, and hashed mobile tokens are positive. Static Compose database credentials, publicly bound DB port, localStorage JWT, unconstrained multipart buffering, no evidenced TLS/secret manager, and dev-only identity are significant gaps. |
| **Maintainability** | **Partial** | Modules, typed DTOs, Prisma schema, focused service tests, and documentation support maintenance. There is no CI quality gate; web tests are absent; repository lint has reported broad line-ending/Prettier failures; and the API lint script includes `--fix`, so lint may modify source. |
| **Flexibility** | **Partial** | Jira and storage provider boundaries are designed for substitution. Live Jira, Entra, email, SharePoint, and S3 are not implemented. Some accepted config values therefore exceed actual supported behavior. |
| **Safety** | **Low applicability / not evidenced** | This is not a safety-critical system in the supplied scope. The workflow handles company equipment and signed records; mistaken issue/return records can still have operational or legal consequences. No formal hazard analysis, approval controls, or records-retention assessment was supplied. |

### Overall quality conclusion

The codebase has **good MVP-level structure and a number of sound controls**,
but the evidence does **not** support a claim that the product conforms to
ISO/IEC 25010 or is production-ready. In particular, performance efficiency,
interaction capability, reliability under failure, and safety/operational
assurance have not been measured against defined requirements.

ISO/IEC 25010 is a quality model; using it as a checklist does not itself
certify a product. ISO conformity claims require agreed requirements,
measures, evidence, controlled evaluation, and the appropriate independent
assessment for the claim being made.

## Prioritized recommendations

### P0 — before any production or network-accessible pilot

1. **Remove default database credentials.** Use generated secrets from a
   secret store or protected deployment environment. Do not commit secrets
   into Compose files. Bind the database port to `127.0.0.1` for local-only
   use, or remove its host port entirely where only containers need access.
2. **Rotate exposed/reused development secrets.** The value supplied for
   `JWT_SECRET` is explicitly development-only. If it is real, reused, or
   has been used outside an isolated local environment, rotate it and
   invalidate existing sessions.
3. **Enforce request size limits at multipart ingress.** Set Multer
   `fileSize`, `files`, and relevant request limits on the public mobile
   upload interceptor, and enforce proxy/request-body limits. Consider
   streaming or disk-backed temporary uploads, cleanup on failure, and
   concurrency limits. Test oversized and many-file requests.
4. **Make identity and session storage an explicit production decision.**
   Implement approved enterprise SSO or formally approve a hardened local
   account model. Assess moving JWTs from localStorage to Secure,
   HttpOnly, SameSite cookies or another reviewed session strategy, with
   CSRF controls if cookies are used.
5. **Define production URLs and TLS.** Configure `WEB_URL`, `APP_URL`,
   `NEXT_PUBLIC_API_URL`, and `APP_PUBLIC_LOCAL_URL` for the deployed
   environment; mobile QR links must resolve from the phone, not to
   `localhost`. Serve the app and API over HTTPS.
6. **Prohibit development seed data in production.** Add an explicit
   environment guard around seeding and ensure no default users/passwords
   are created in production.

### P1 — before general rollout

7. **Create CI release gates.** Use lockfile-based clean install; run API and
   web builds, type checks, lint, unit/e2e tests, Prisma schema validation,
   migration checks, dependency scan, and container scan. Remove auto-fix
   behavior from the lint check and fix the repository's baseline formatting
   issues in a controlled change.
8. **Add API and web readiness checks.** Include health/readiness endpoints
   and Compose/container healthchecks. Define startup behavior for database
   unavailability and make schema migration a deliberate release step.
9. **Test full business-critical workflows.** Add end-to-end tests for each
   document type, status transitions, signed-file upload, mobile token
   expiry/one-time use, role denial, and database persistence across restart.
   Add frontend tests for login, wizard validation, and failure states.
10. **Establish backup and recovery.** Define retention, encryption,
    off-site storage, and access policy for database and file volumes. Run
    and record a restore test; define target RPO/RTO.
11. **Close dependency findings deliberately.** Re-run `npm audit` against
    the current lockfile, prioritize reachable critical/high advisories,
    upgrade with compatibility tests, and record accepted residual risk.
12. **Harden observability and audit guarantees.** Redact tokens, passwords,
    and personal data from logs; define retention and access to audit data;
    prevent audit-row mutation at the database/permission layer or document
    exactly which attribution changes are permitted.
13. **Align configuration with supported features.** Drive throttling from
    validated configuration or remove unused settings; reject unsupported
    storage providers during environment validation. Add production-only
    rules for secret length, non-empty URL validation, and forbidden
    development defaults.
14. **Test failure handling for mobile upload.** Coordinate token
    consumption, durable file save, and database writes so storage/database
    failure has a documented recovery path without silently losing the
    user's only upload link.

### P2 — maturity and continuous improvement

15. Define measurable SLOs: API latency percentiles, PDF-generation time,
    maximum upload sizes, availability, concurrent users, and acceptable
    error rates. Establish and run representative load tests.
16. Define accessibility target (for example WCAG 2.2 AA where appropriate)
    and validate keyboard use, labels, contrast, screen readers, and mobile
    upload behavior with automated and manual tests.
17. Add supported-browser/device tests, API contract documentation (such as
    OpenAPI), and a versioning/deprecation policy.
18. Establish records governance with the business owner: document
    retention, legal holds, deletion/export requests, access reviews, and
    signed-file integrity procedures.
19. Decide and document the product boundary for Jira: keep manual/mock MVP
    behavior clear to users, and enable live read-only integration only after
    approved credentials, scopes, mappings, and tests exist.

## Suggested acceptance gates

Before labeling a release production-ready, require at minimum:

- No default or development secrets; secrets are supplied and rotated through
  an approved mechanism.
- Database has no unnecessary network exposure; external traffic uses TLS.
- Upload request and concurrency limits are enforced before unbounded memory
  allocation.
- CI is green for clean install, build, lint, type checks, migrations,
  unit/e2e tests, and dependency/container scans.
- API, web, and database healthchecks pass; restart and dependency-failure
  behavior is documented.
- Tested restore of both PostgreSQL and document storage meets the agreed
  RPO/RTO.
- Business owner accepts document templates, role matrix, lifecycle,
  retention, and operational workflows.
- Defined performance and accessibility requirements have test evidence.

## Current execution and repository status

The earlier Docker run completed successfully after local fixes: database
migrations applied, development seed data was created, the login endpoint and
document listing were verified, and all 107 API tests passed. The frontend
login page returned HTTP 200. A later environment check found the Docker
Desktop Linux engine unavailable, so no fresh run was possible at this
assessment date.

The README commit is pushed to `main`. The Docker/storage implementation and
configuration follow-ups are still local and uncommitted. Review the current
Git status before preparing a release or publishing changes.
