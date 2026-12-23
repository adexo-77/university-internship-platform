# UniPath

**University Learning & Internship Platform**

From Learning to Opportunity.

[![CI](https://github.com/adexo-77/university-internship-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/adexo-77/university-internship-platform/actions/workflows/ci.yml)

A web platform that integrates academic coursework management, assignment submission and grading, verified corporate internship postings, and university administrative oversight into a unified system. Built with Python FastAPI, PostgreSQL, and React with TypeScript, it enforces server-side role-based access control, relational data integrity, and strict input validation across all workflows.

![Student dashboard showing course progress, study plan next steps, suggested internships, and achievement badges](docs/screenshots/student-dashboard.png)
*Full student dashboard displaying academic metrics, course progress bars, rule-based study plan next steps, matching internship recommendations, and achievement badges.*

![Rule-based weekly study plan and progress summary](docs/screenshots/study-plan.png)
*Deterministic rule-based weekly study plan displaying progress summary, workload alerts, and daily schedule allocations.*

## Features

- **Students**: Browse published courses, enroll with duplicate guards, access reference links, submit coursework with automatic late detection, view a deterministic rule-based weekly study plan and progress summary (`/study-plan`), discover vetted internships with rule-based match scores, apply with cover letters, and track progress with milestone achievement badges.
- **Instructors**: Author courses with structured syllabi, manage course publication status (`draft` or `published`), attach external reference links, set assignments with maximum point thresholds and deadlines, review student submissions, and submit bounded numeric grades with qualitative feedback.
- **Partner Organizations**: Maintain company profile, post internship listings with work mode and duration parameters, edit drafts, submit postings for institutional review, track applicant pipelines, and manage candidate hiring decisions (`submitted` &rarr; `shortlisted` &rarr; `accepted` / `rejected`).
- **Coordinators**: Review pending organization registrations, moderate submitted internship listings (approve or reject with feedback notes), inspect listings across all statuses, and monitor applicant rosters in read-only mode.
- **Administrators**: Platform-wide metrics dashboard, user account provisioning, account activation/deactivation guards, administrative password resets, organization approvals, internship moderation, and safe CSV data exports.
- **AI Foundation (Off by Default)**: Opt-in AI assistance infrastructure with a provider abstraction (offline mock by default), a guard layer enforcing consent, per-user and global daily quotas, a kill switch, and an output sanitizer. Users manage consent on the Account page; prompts never include names, emails, or submission text. Three student-only generative features are available when enabled: **Study Coach** (short note from your rule-based study plan), **Cover Letter Draft** (draft for an open internship from posting + your profile), and **Course Q&A** (answer a question from course details and learning resources). Each falls back to `unavailable` (or the rule-based summary for Study Coach) when AI is off, consent is missing, or the provider fails.

## Quick Start

### 1. Demo (Docker)

Run the full containerized platform (PostgreSQL 16 via `postgres:16.4-alpine`, auto-migrated & pre-seeded FastAPI backend via `python:3.12.7-slim-bookworm`, and React SPA built with `node:20.18.0-alpine` served via `nginx:1.27.2-alpine` reverse proxy) with a single command:

```powershell
docker compose up --build -d --wait
```

Open [http://localhost:8080](http://localhost:8080). This stack runs on port `8080` and uses an isolated container PostgreSQL database volume (`postgres_data`).

To stop and remove containers and demo volumes:

```powershell
docker compose down -v
```

### 2. Development (Native)

For development with Hot Module Replacement (HMR) and FastAPI auto-reload:

```powershell
# One-time setup: configure virtual environment, install dependencies, and run migrations
python scripts/setup_dev.py

# Launch backend (:8001) and frontend (:5173) together with prefixed logs
python scripts/dev.py
```

Open [http://localhost:5173](http://localhost:5173). This stack runs on port `5173` (proxied to `:8001`) and connects to your local host PostgreSQL instance on port `5432` (`university_platform`).

## Demo Accounts

All seeded demo accounts share the password `12345678` (demo-only, populated via `scripts/seed_demo.py`). For workflow walkthroughs, see [docs/user-guide.md](docs/user-guide.md).

| Name | Role | Email |
| :--- | :--- | :--- |
| Dr. Mulugeta Assefa | Admin | `mulugeta.assefa@example.com` |
| Ms. Selamawit Tadesse | Coordinator | `selamawit.tadesse@example.com` |
| Dr. Tadesse Bekele | Instructor | `tadesse.bekele@example.com` |
| Ms. Hana Worku | Instructor | `hana.worku@example.com` |
| Abel Tesfaye | Student | `abel.tesfaye@example.com` |
| Meron Girma | Student | `meron.girma@example.com` |
| Dawit Lemma | Student | `dawit.lemma@example.com` |
| Yohannes Haile | Organization (Approved) | `yohannes.haile@example.com` |
| Rahel Desta | Organization (Approved) | `rahel.desta@example.com` |
| Eyob Kassa | Organization (Pending) | `eyob.kassa@example.com` |

## Tech Stack

| Layer | Technologies | Key Libraries / Tools |
| :--- | :--- | :--- |
| **Backend** | Python 3.12+ (`python:3.12.7-slim-bookworm`), FastAPI, Uvicorn | SQLAlchemy 2, Alembic, psycopg 3, Pydantic v2 |
| **Frontend** | Node 20 (`node:20.18.0-alpine`), React 18, TypeScript (strict), Vite | Tailwind CSS, Lucide React, React Router 6 |
| **Database** | PostgreSQL 16 (`postgres:16.4-alpine`) | Relational constraints, triggers, indexes |
| **Testing** | Pytest, Vitest, React Testing Library | FastAPI TestClient, Ruff, ESLint, Prettier |
| **Packaging** | Docker, Docker Compose, Nginx (`nginx:1.27.2-alpine`) | Multi-stage container builds, Alpine runtime |

## Architecture

```mermaid
graph LR
    Browser["Browser / SPA<br/>(React 18 + TS)"] -->|HTTP / :8080| Nginx["Nginx Reverse Proxy"]
    Nginx -->|Static Assets| SPA["Vite Dist Bundle"]
    Nginx -->|/api Proxy| FastAPI["FastAPI Backend<br/>(Port 8000)"]
    FastAPI -->|SQLAlchemy 2 / psycopg 3| Postgres[("PostgreSQL 16")]
```

## Testing & Quality Assurance

Run backend and frontend verification suites locally:

```powershell
# Backend lint, format check, and tests
.\backend\.venv\Scripts\ruff.exe check backend/
.\backend\.venv\Scripts\ruff.exe format --check backend/
.\backend\.venv\Scripts\pytest.exe -v

# Frontend lint, format check, tests, and production build
npm run --prefix frontend lint
npm run --prefix frontend format:check
npm test --prefix frontend -- --run
npm run --prefix frontend build
```

### End-to-End (E2E) Browser Testing (Playwright)

The platform provides an automated Playwright browser test suite covering crawler discovery, WCAG AA accessibility audits, real CSV downloads, responsive viewports (360px to 1920px), error boundaries, and end-to-end user flows across all five roles.

> [!NOTE]
> The E2E suite is a developer verification tool run against the local Docker stack; it is not executed in headless CI environments.

**Test Architecture**:
- **Authentication Setup & `storageState` Reuse**: The `setup` project (`e2e/auth.setup.ts`) logs in once per role, storing session cookies in `e2e/.auth/<role>.json`. Subsequent test projects reuse these credentials directly, reducing HTTP login volume from hundreds of requests to just 5 initial sessions and staying well below the default security rate limits.
- **Fast Non-Destructive Suite (`npm run test:e2e:fast`)**: Runs crawler discovery, axe-core WCAG AA audits, layout overflow checks, and error paths across 5 viewport projects (`mobile-360`, `mobile-390`, `tablet-768`, `desktop-1440`, `desktop-1920`) without mutating application data.
- **Destructive Functional Flows (`npm run test:e2e:flows`)**: Executes multi-step transactional flows (enrollments, assignment grading, internship reviews, and CSV exports) sequentially in a dedicated `flows` project on desktop (`1440px`), with automated demo database resets (`scripts/seed_demo.py --reset-demo`) to guarantee isolation and repeatability. Verified invariants include:
  - **Academic Integrity Guard**: A student cannot leave an enrolled course once graded work exists (`409 Conflict: GRADED_WORK_EXISTS`), preventing orphaned submissions and preserving instructor grading history.
  - **Application Withdrawal Finality**: Withdrawing an internship application is terminal; students cannot re-apply to the same posting once withdrawn, protecting employer applicant pipeline integrity.
  - **Rule-Based Student Study Plan**: Students access a deterministic study schedule and weekly progress summary via `GET /api/students/me/study-plan?days=7` (window 3 to 14 days). Point-based effort estimates (&le; 20 pts: 45 min, &le; 50 pts: 90 min, &gt; 50 pts: 150 min) schedule urgent work first, then place remaining coursework on the earliest days with free capacity, never after the due date, under a 120-minute daily cap. Items unable to fit in available capacity before their due dates are flagged "tight" and scheduled starting today up through the due date, overdue work is scheduled immediately on today with priority, and suggested internships prompt applications with explicit profile completion guidance. All logic is pure and deterministic without AI.

**Prerequisites**:
1. Start the Docker stack with the testing override for relaxed rate limits:
   ```powershell
   docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d
   ```
2. Reseed the pristine demo dataset:
   ```powershell
   docker compose exec backend python -m scripts.seed_demo --reset-demo -y
   docker compose exec backend python -m scripts.seed_demo
   ```

**Commands & Runtime**:
```powershell
Set-Location frontend

# Full test suite (setup + 5 viewports + flows, finishes in under 10 minutes):
npm run test:e2e

# Fast non-destructive suite across all 5 viewports (~4-5 minutes):
npm run test:e2e:fast

# Functional flows on desktop with automated seed reset (~1-2 minutes):
npm run test:e2e:flows
```

## AI Features (Opt-In, Off by Default)

Three student-only generative features are available when you enable them:

- **Study Coach** (`POST /api/ai/study-coach`): A short note summarizing your rule-based study plan (window, counts, task titles, due dates, effort minutes). Falls back to the rule-based summary when AI is off, consent missing, or provider fails.
- **Cover Letter Draft** (`POST /api/ai/cover-letter`): Draft a cover letter for an open internship from the posting title/requirements and your department, year, and skills. Returns `unavailable` when AI is off, consent missing, or provider fails; the form is unchanged.
- **Course Q&A** (`POST /api/ai/course-qa`): Ask a question (1–300 chars) about an enrolled published course; the server builds a prompt from the course title, description, up to 15 learning resource titles/descriptions, and your question. Returns `unavailable` when AI is off, consent missing, or provider fails; unknown/draft/non-enrolled courses return `404`.

All three require an authenticated student session, explicit consent on the **Account** page, and `AI_ENABLED=true`. The live demo deployment runs **without AI enabled**.

### Trying AI features locally (no network)

1. Copy `.env.example` to `.env` at the project root.
2. Set `AI_ENABLED=true` and `AI_PROVIDER=mock` (the default).
3. Start the dev stack (`python scripts/dev.py`) or Docker stack (`docker compose up`).
4. Log in as a student, open **Account**, enable **AI assistance**, then visit Study Plan, an internship Apply page, or a Course Detail page.

The mock provider is deterministic, requires no API key, and makes no network calls. To use a real OpenAI-compatible provider, set `AI_PROVIDER=openai_compatible`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, and optionally `AI_TIMEOUT_SECONDS` and `AI_MAX_OUTPUT_TOKENS` (default 1500; a cap, not a target). Never commit a real API key.

See [docs/ai.md](docs/ai.md) for the full architecture, privacy model, quotas, and provider details.


## Security Overview

- **Authentication & Sessions**: Stateful server sessions using cryptographically random 32-byte tokens hashed with SHA-256 in PostgreSQL, transmitted via `HttpOnly`, `SameSite=Lax` cookies.
- **Password Security**: Password hashing uses Python standard library `hashlib.scrypt` (per-user salt, N=16384, r=8, p=1). Hashes are excluded from all API response models.
- **Authorization**: Server-side Role-Based Access Control (RBAC) enforced via FastAPI dependencies and service logic. UI guards are convenience layers only.
- **Input & Output Defenses**: Pydantic runtime schema validation, SQLAlchemy parameterized queries against SQL injection, HTML input sanitization against XSS, and formula-injection neutralization on CSV exports.
- **Traffic Controls**: Sliding-window rate limiters on authentication routes, origin verification on state-changing requests, and a 256 KB request size cap.
- **AI Safety**: AI is off by default (`AI_ENABLED=false`), requires explicit user consent, enforces per-user and global daily quotas, and never sends names, emails, or submission text to the provider. The API key is held as a `SecretStr` and never logged. Three student features exist (Study Coach, Cover Letter Draft, Course Q&A) but remain opt-in and off by default.

## Documentation Index

- [docs/architecture.md](docs/architecture.md): Topology, component boundaries, and endpoint security matrix.
- [docs/database.md](docs/database.md): Mermaid ER diagram, table schemas, foreign key relationships, and indexes.
- [docs/security.md](docs/security.md): Threat model, authentication architecture, and security controls.
- [docs/ai.md](docs/ai.md): AI foundation architecture, privacy model, quotas, and offline development.
- [docs/requirements.md](docs/requirements.md): Requirements coverage traceability matrix.
- [docs/api.md](docs/api.md): Complete REST API endpoint reference and query parameters.
- [docs/user-guide.md](docs/user-guide.md): Persona workflows, demo instructions, and visual interface walkthroughs.
- [docs/demo-script.md](docs/demo-script.md): Demo walkthrough script and technical Q&A reference.
- [docs/design.md](docs/design.md): Design system tokens, color palettes, and UX component rules.
- [docs/deployment.md](docs/deployment.md): Demo sharing via Cloudflare tunnel, operational limits, and production upgrade path.
- [CHANGELOG.md](CHANGELOG.md): Versioned release history grouped by capability.

## Roadmap & Known Limitations

- Rankings and leaderboards are not built.
- File uploads are not built (resources are links).
- Email verification and self-service password reset are not built.
- The rule-based study plan and internship suggestions remain rule-based; AI does not drive them.
- The live demo deployment runs without AI enabled.
- CI audits only the dependencies that ship (`npm audit --audit-level=high --omit=dev` and `pip-audit` on `backend/constraints.txt`), and both pass; a full `npm audit` also reports advisories in development tools only (vitest, vite, esbuild, tinypool, cross-spawn, minimatch, ws, typescript-eslint), which are not part of the production bundle. Some of their advisories (cross-spawn, minimatch, ws, postcss-selector-parser, semver) have non-breaking fixes available via plain `npm audit fix` that have not been applied yet; the vitest, vite, esbuild and tinypool chain needs major upgrades (vitest 5, vite 8), deferred to avoid breaking the test setup.
- Cloud deployment is not provisioned (Docker Compose only).

## Development

The project codebase was developed using automated tooling and verified against comprehensive test suites in Python and TypeScript. All architectural constraints, file-size limits, and conventions are specified in [AGENTS.md](AGENTS.md).
