# Changelog

All notable changes to the **University Learning &amp; Internship Platform** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **AI Foundation (Phase A, Infrastructure Only)**:
  - Off-by-default configuration (`AI_ENABLED`, `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY` as `SecretStr`, `AI_MODEL`, `AI_TIMEOUT_SECONDS`, `AI_MAX_OUTPUT_TOKENS`, `AI_DAILY_LIMIT_PER_USER`, `AI_DAILY_LIMIT_GLOBAL`, `AI_CACHE_TTL_SECONDS`).
  - Provider abstraction (`services/ai_provider.py`) with a deterministic offline `MockProvider` and an `OpenAICompatibleProvider` that retries on timeout and 5xx responses.
  - Guard layer (`services/ai_guard.py`) with kill switch, consent enforcement, prompt length caps, bounded in-memory cache, per-user and global daily quotas, and a plain-text output sanitizer.
  - `ai_usage_daily` model and migration `718e43c6e30a`; `users.ai_consent_at` column and migration `6f2bdc1d19f9`.
  - Thin endpoints `GET /api/ai/status` and `PUT /api/ai/consent` for authenticated users.
  - Frontend opt-in consent panel (`AiSettingsSection`) on the Account page with a plain-language privacy explanation and `useAiStatus` hook.
  - Tests: `test_ai.py`, `test_ai_provider.py`, `test_ai_endpoints.py`, `useAiStatus.test.ts`, `AiSettingsSection.test.tsx`.
  - Documentation: `docs/ai.md` plus updates to `README.md`, `docs/security.md`, `docs/requirements.md`, and `docs/openapi.json`.
- **AI Study Coach (Phase B1a)**:
  - Student-only `POST /api/ai/study-coach` (`services/study_coach.py`, `schemas/study_coach.py`) builds a fixed system prompt and a data-only user prompt from the rule-based study plan (window, counts, task titles, due dates, effort minutes) and calls the guard with feature `study_coach`.
  - Prompts exclude names, emails, user IDs, and submission text; task titles are treated as data, never instructions. Output is plain text only.
  - Returns `{ text, source }`; falls back to the rule-based summary (HTTP 200) when AI is off, consent is missing, the provider is slow or failing, or output is empty; a daily-limit refusal keeps the guard `429` with `Retry-After`.
  - Frontend "Coach note" card on the Study plan page (`StudyCoachCard`) with a "Get coach note" button shown only when AI is enabled and consented, an Account-settings hint when available but not consented, and a clear 429 message.
  - Tests: `test_study_coach.py`, `StudyCoachCard.test.tsx`, `StudyPlanPage.coach.test.tsx`, plus the role-matrix entry in `test_authorization_sweep.py`.
- **AI Cover Letter Draft (Phase B1b)**:
  - Student-only `POST /api/ai/cover-letter` (`services/cover_letter.py`, `schemas/cover_letter.py`) drafts a cover letter for an open internship. The client sends only `{ internship_id }`; the server builds a fixed system prompt and a data-only user prompt from the posting title and requirements plus the student's department, year, and skills (capped in count and length).
  - Prompts exclude name, email, user ID, university, bio, and organization contact details; posting text and skills are treated as data, never instructions. Output is plain text capped to the 5000-character cover letter maximum.
  - No rule-based template exists, so when AI is off, consent is missing, the provider is slow or failing, or output is empty, the endpoint returns `{ text: null, source: "unavailable" }` with HTTP 200 and the form is unchanged; a daily-limit refusal keeps the guard `429`; an unknown or non-open posting returns `404`.
  - Frontend "Draft with AI" action on the apply form (`ApplyForm`), shown only when AI is enabled and consented, fills an empty field directly or asks for confirmation before replacing existing text, shows the AI notice, and displays clear unavailable and 429 messages.
  - Tests: `test_cover_letter.py`, `test_cover_letter_prompt.py`, `ApplyForm.test.tsx`, plus the role-matrix entry in `test_authorization_sweep.py`.
- **AI Study Coach Fixes (Phase B1c)**:
  - The study-coach system prompt now requires 2 to 3 friendly sentences under 60 words that only encourage and summarize the given facts, with no lists, schedule, day names, or invented numbers, and must not contradict the provided counts.
  - The user prompt now states overdue count, upcoming count, and total planned minutes as explicit facts; AI output is capped to 400 characters.
  - The Study plan page renders the AI note as plain text with the `AiNotice` label ("AI-generated draft. Check it before use.").
  - The Account AI panel now accurately states what each feature sends (study coach: task titles, due dates, effort minutes, counts; cover letter: posting title and requirements, department, year, up to 12 skills) and that name, email, user id, university, bio and submitted text are never sent.
  - Tests: `test_study_coach_prompt.py`; updated `AiSettingsSection.test.tsx`, `StudyCoachCard.test.tsx`, and `StudentApplicationPanel.test.tsx`.
- **AI Test Isolation & Token Default (Phase B1d)**:
  - The backend test suite is now independent of the developer's root `.env` for every `AI_*` setting: an autouse fixture in `backend/tests/conftest.py` forces AI off, the mock provider, no API key, no base URL, no model, and default limits, both in the process environment and on the already-imported global `settings` object. Tests that need AI on keep building their own `Settings(...)`.
  - `AI_MAX_OUTPUT_TOKENS` default raised from 400 to 1500 (still configurable) so reasoning models, which spend part of the output budget on hidden reasoning, are not cut off or empty; the value is a cap, not a target.
  - Tests: `test_ai_endpoints.py` gains an isolation-proof test; `docs/ai.md` documents reasoning models and the cap.
- **AI Course Q&amp;A (Phase D1)**:
  - Student-only `POST /api/ai/course-qa` (`services/course_qa.py`, `schemas/course_qa.py`) answers a question (1 to 300 characters, stripped, control characters removed, extra fields forbidden) about an enrolled published course (404 otherwise).
  - Prompts include only the course title and description, up to 15 learning resource titles and descriptions, and the question as data; student names, emails, user IDs, grades, and submissions are never included and questions are never logged.
  - Returns `{ text, source }` with `source: "unavailable"` and HTTP 200 on AI off, missing consent, provider errors, or empty output; daily-limit refusal keeps `429` with `Retry-After`.
  - Frontend "Ask about this course" card (`CourseQaCard`) on `CourseDetailPage` for enrolled students when AI is enabled and consented, with 300-character counter, privacy note, `AiNotice` on answers, and preserved question text.
  - Tests: `test_course_qa.py`, `test_course_qa_prompt.py`, `CourseQaCard.test.tsx`, updated `AiSettingsSection.test.tsx`, and role-matrix entry in `test_authorization_sweep.py`.
- **Frontend dependency security fix**: Updated `react-router` and `react-router-dom` to `7.18.7` (exact pin) to resolve two high-severity npm audit findings: denial of service via route-manifest path expansion during SSR rendering and prototype pollution via the vendored turbo-stream deserializer. No major version jump; CI audit now reports 0 vulnerabilities.
- **Backend dependency security fix**: Pinned `filelock` to `4.3.0` in `backend/constraints.txt` to resolve 30 pip-audit advisories (CVE-2026-144352 and related) in `filelock 4.2.9`. CI audit now reports no known vulnerabilities.
- **UniPath branding**: Product brand is now "UniPath" ("Uni" in ink, "Path" in petrol) with a flat stroke-based SVG mark (U plus crossing path, graduation cap) using an SVG mask knock-out gap. Pages show the descriptor "University Learning & Internship Platform" and, on the login and register pages only, the tagline "From Learning to Opportunity." Favicon, touch icons, theme colour, and page titles updated; no routes, API paths, or colours changed.

### Fixed
- Study plan summary tiles now read the backend keys `total_suggested_minutes` and `overdue_count` (previously `total_scheduled_minutes` and `overdue_assignments_count`, which rendered empty); the `StudyPlanMetrics` type mirrors the full backend schema and a unit test asserts every tile renders its OpenAPI-backed value.
- `NotificationsPage` and `StudyPlanPage` are wrapped in `AppShell` (sidebar, top bar, page container) like other top-level pages, with sidebar brand and layout covered by tests.

### Docs
- Docs: documented development-tool audit findings and the temporary demo host.

## [1.2.0] - 2026-10-28

### Added
- **Student Study Plan &amp; Weekly Progress Summary (Rule-Based, No AI)**:
  - Deterministic scheduling and progress service (`services/study_plan.py`, `services/study_plan_scheduler.py`, `services/study_plan_summary.py`) with no AI or external network calls:
    - Point-based effort estimation (&le; 20 pts: 45 min, &le; 50 pts: 90 min, &gt; 50 pts: 150 min).
    - 120-minute daily effort cap per calendar day.
    - Urgent work prioritized first, then remaining coursework scheduled on earliest days with free capacity before due dates; tasks unable to fit before deadlines flagged as "tight" and scheduled from today; overdue tasks scheduled immediately on today with "overdue" flag.
    - Suggested internships within study window added with "Apply by <date>" and profile completion notice for incomplete profiles.
    - Browser timezone offset integration: optional `utc_offset_minutes` (-720 to 840) query parameter on `GET /api/students/me/study-plan` automatically sent by frontend to compute days and deadline boundaries in the student's local time (UTC+3 for Addis Ababa).
    - Transparent application status breakdown in weekly summary sentences reflecting all application states accurately.
    - Strictly additive demo dataset scenarios: baseline academic progress, badges, and application states preserved, with study plan scenarios hosted cleanly on new Introduction to Programming assignments.
    - Generated headline, 3 to 5 plain summary sentences, and progress metrics.
  - Thin router endpoint `GET /api/students/me/study-plan` (query parameter `days`: 3 to 14, default 7), restricted strictly to authenticated students.
  - Frontend `StudyPlanPage` at `/study-plan` with window switcher (7/14 days), summary card, daily schedule breakdown, overdue/tight badges, and expandable "Deterministic rules" disclosure.
  - Compact `StudentNextStepsCard` integrated into `StudentDashboard`.
  - Comprehensive unit, integration, and e2e test coverage (`test_study_plan_rules.py`, `test_study_plan_access.py`, `StudyPlanPage.test.tsx`, `StudentNextStepsCard.test.tsx`, Playwright e2e spec `study-plan.spec.ts`).
  - Synchronized OpenAPI specification in `docs/openapi.json`.
- **Rule-Based Suggested Internships &amp; Student Preferences**:
  - `student_profiles` model extended with `preferred_work_modes` (`VARCHAR(16)[]`, options: `remote`, `hybrid`, `onsite`) and `preferred_location` (`VARCHAR(80)`), backed by Alembic migration `04aa253deb9b`.
  - Pydantic schema validation rejecting invalid work modes, duplicates, control characters, or oversized location strings.
  - Deterministic suggestion scoring service (`services/internship_suggestion.py`) computing scores (0% to 100%) dynamically on read from live data without persistent table overhead:
    - Skill overlap: up to 60 points (12 points per matched skill, up to 5 skills).
    - Preferred work mode match: up to 20 points (20 for exact preference match, 10 if student has no preference, 0 for mismatch).
    - Preferred location / remote match: up to 20 points (20 for remote posting or exact city match, 10 if student has no preference, 0 for mismatch).
    - Qualifying threshold: $\ge 30$ points total and at least 1 matched skill required.
    - Tie-breaking: sorted deterministically by score descending, then application deadline ascending (soonest first), then posting ID descending.
    - Reason payloads detailing matched skills, work mode alignment, location alignment, and contextual reason codes.
  - Thin router endpoint `GET /api/internships/suggestions` with `limit` query parameter (default 5, max 20), restricted to authenticated students.
  - Frontend `StudentPreferencesFields` component integrated into `StudentProfileForm` enabling students to toggle preferred work modes and update target locality.
  - Frontend `SuggestedInternshipsSection` component with score badge chips (`XX% match`), matched skill badges, work mode and location matching explanations, toggleable "How matching works" breakdown note, and profile navigation empty state when skills are unset.
  - Integrated suggestions into `InternshipsPage` (limit 5) and `StudentDashboard` (compact mode, limit 3).
  - Realistic demo dataset seeding: student preferences seeded for Abel Tesfaye and Meron Girma, plus a new `Frontend Operations Intern` posting at Jimma University ICT Directorate.
  - Extended test suite: `test_student_profile_preferences.py`, `test_internship_suggestion_scoring.py`, `test_internship_suggestions.py`, `SuggestedInternshipsSection.test.tsx`, `StudentPreferencesFields.test.tsx`, and updated demo seed tests.
  - Synchronized OpenAPI specification in `docs/openapi.json`.

## [1.1.0] - 2026-10-27

### Added
- **Course Learning Resources**:
  - `course_resources` database model and Alembic migration with cascade foreign key and index on `course_id`.
  - Backend endpoints under `/api`: `GET /api/courses/{id}/resources`, `POST /api/courses/{id}/resources`, `PATCH /api/resources/{id}`, and `DELETE /api/resources/{id}` with thin routers and domain logic in `services/course_resource.py`.
  - Access controls: resources are visible to owner instructor, platform admin, or enrolled students on published courses. Only owner instructors can add, edit, or delete resources.
  - Strict input validation rejecting `javascript:`, `data:`, non-http(s) schemes, null bytes, and control characters, with extra fields forbidden and a 50-resource limit per course.
  - Frontend `CourseResourcesSection` component with list, modal forms, `ConfirmModal` deletion dialogues, and clear empty states for owners vs enrolled students.
  - Realistic demo course resources seeded into demo dataset with idempotency guards and extended seed tests.
- **In-App Notifications**:
  - `notifications` database model with `notification_kind` enum, foreign key with cascade to `users.id`, relative `link_path` validation, and indexed `is_read` and `created_at`.
  - Alembic migration `f5b72183c0aa` creating `notifications` table and PostgreSQL database trigger `trg_prune_notifications` calling `prune_user_notifications()` automatically enforcing a 200-item ceiling per recipient user.
  - Domain event triggers across service layer for 10 distinct events: submission graded, application decision, assignment created, first submission on assignment, application received, internship review status, organization review status, new organization registration, internship submitted for review, and administrative password reset.
  - Actor exclusion logic preventing self-notifications on user-initiated actions.
  - Thin router endpoints under `/api`: `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/{id}/read`, and `POST /api/notifications/read-all`.
  - Frontend `NotificationBell` with unread badge counter, `useUnreadCount` hook with 60-second document visibility polling and focus refetch, `NotificationsPage` with unread highlights, filter, individual mark-as-read, and bulk read-all actions.
  - Realistic notification seeding across demo personas with idempotency guards and extended seed tests.
- **Internship Coordinator Role**:
  - `coordinator` role added to native PostgreSQL `user_role` enum via Alembic migration `4486e293b423` using `autocommit_block()`.
  - Self-registration restricted to student and organization; coordinators can only be provisioned by administrators via the admin user form or `scripts/create_user.py`.
  - Server-side role enforcement: coordinators and admins may list and decide on organization approvals (`/api/admin/organizations*`), review, approve, reject with notes, and take down internship postings (`/api/admin/internships*`), list all platform internships across all statuses, and read applicant rosters in read-only mode (`/api/internships/{id}/applications`).
  - Strict security boundaries: coordinators are forbidden (`403 Forbidden`) from user administration (`/api/admin/users*`), administrative password resets, course administration, or system health status.
  - Dual notifications: events that notify admins (new organization registered, internship submitted for review) notify both active admins and coordinators.
  - Dedicated coordinator dashboard (`GET /api/dashboard/coordinator`) returning pending organization approvals, postings pending moderation, live open postings, applicant pipeline distribution, and coordinator completed reviews count.
  - Frontend coordinator workspace: custom navigation (Dashboard, Organizations, Internship reviews, Internships, Account, notification bell), dedicated `CoordinatorDashboard` component, route guards, admin user form coordinator option, and badge rendering.
  - Realistic demo coordinator Ms. Selamawit Tadesse seeded into demo dataset, with updated seed tests, user guide, demo script, and documentation.
- **Achievement Badges &amp; Safe CSV Reports**:
  - Student achievement badges computed dynamically on read from live data without persistent table overhead (`GET /api/students/me/badges`), evaluating 8 milestone definitions (First submission, On-time habit, High achiever, Perfect score, Course finisher, Profile complete, First application, Offer accepted) with progress counters.
  - Centralized safe CSV exporter (`services/csv_export_writer.py`) implementing formula-injection protection (neutralizing cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` via leading single quote `'`), UTF-8 Byte Order Mark (`\xef\xbb\xbf`) for correct Amharic decoding in Excel, 10,000 row capping, and `Cache-Control: no-store` header.
  - CSV endpoints under `/api`: `GET /api/courses/{id}/gradebook.csv` (owner instructor or admin), `GET /api/internships/{id}/applicants.csv` (owner organization, coordinator, or admin), `GET /api/admin/reports/applications.csv` (coordinator or admin), and `GET /api/admin/reports/users.csv` (admin only, excluding sensitive credentials and hashes).
  - Frontend badges display: Achievements &amp; Badges component on student dashboard and profile page rendering earned badges in solid petrol and unearned badges with progress text.
  - Frontend CSV exports: One-click Export CSV buttons on course detail page, internship applicants section, and dedicated Reports page (`/admin/reports`) for admin and coordinator roles.
  - Seed demo enhancements: Abel earns 6 achievement badges, Meron earns 3; extended seed tests.
  - Refactored `services/assignment.py` into `assignment.py` and `assignment_query.py` to maintain all files strictly under 250 physical lines.

### Fixed
- **Consistency &amp; Documentation Truth Audit**:
  - Synchronized demo facts across `README.md` and `docs/user-guide.md` to reflect Abel Tesfaye's ER Diagramming grade of 100/100 matching seeded dataset.
  - Clarified top navigation notification bell documentation to near-real-time (60-second polling).
  - Fully documented all 8 student achievement badge rules and the 4 role-scoped CSV exports in `README.md`.
  - Updated limitations in `README.md` and traceability matrix in `docs/requirements.md` to confirm badges are implemented while preserving rankings, file uploads, AI recommendations, email verification, and cloud deployment as honest boundaries.
  - Corrected password hashing claims to Python standard library `hashlib.scrypt` with 16-byte random salt.
  - Corrected rate limiter description to in-memory sliding-window rate limiting with injectable clock.
  - Corrected course status claims to `draft` and `published` only.
  - Corrected internship posting claims by removing fictional `stipend` field (`duration_weeks` represents tenure).
  - Corrected organization profile claims by removing fictional `company_size` field.
  - Corrected API handler concurrency claims from asynchronous to synchronous threadpool execution.
  - Corrected student application prerequisite claims to require only `university` and `department`.
  - Updated React Router version claim to React Router 7.
  - Replaced hard-coded test counts with exact execution commands (`pytest` and `npm run test`).
  - Updated `README.md` architecture diagram to show both the Docker path (Nginx on 8080) and local dev path (Vite on 5173).
  - Updated `scripts/create_user.py` help description to `scrypt`, removed CLI `--password` argument, and added environment variable support (`CREATE_USER_PASSWORD` or `PASSWORD`) with secure fallback to `getpass`.
  - Removed obsolete one-off `scripts/docker_check.py` test script.

## [1.0.0] - 2026-10-23

### Added
- **Core Platform Foundation**:
  - FastAPI application structure, database connection pooling via `psycopg` 3 and SQLAlchemy 2, and Alembic version-controlled migration harness.
  - React 18 single-page application with TypeScript (strict, zero `any`), Vite reverse-proxy configuration, and Tailwind CSS design tokens (`petrol`, `chalk`, `ink`, `pencil`, `line`, `moss`, `brick`, `marigold`).
  - Base layout shell with responsive mobile drawer navigation and system health probes (`/api/health`, `/api/health/db`).
- **Authentication &amp; User Profiles**:
  - Stateful server-side session management with cryptographically random tokens stored hashed in PostgreSQL and transmitted via `HttpOnly`, `SameSite=Lax` cookies.
  - Scrypt password hashing with per-user cryptographic salts and timing attack defense (`hashlib.scrypt`).
  - Public registration and authentication flows for students and organizations.
  - Student profile management with bio and skill tag lists; organization corporate profiles with industry and website metadata.
  - CLI administrative user creation tool (`scripts/create_user.py`).
- **Academic Courses &amp; Enrollment**:
  - Course authoring and lifecycle management (`draft`, `published`) for instructors.
  - Searchable public course catalog with keyword, course code, and department filtering.
  - Course enrollment workflows with database-level duplicate guards and withdrawal support (`leave course`).
  - Instructor student roster table displaying enrolled student names, emails, and enrollment dates.
- **Assignments &amp; Submissions**:
  - Assignment creation with due dates, assignment instructions, and maximum score values.
  - Student text submission engine with automatic late submission tagging (`is_late=true`) based on UTC server timestamps.
  - Instructor grading interface with numeric score bounding (0 to max points), qualitative feedback comments, and submission locking once graded.
- **Internships &amp; Applications**:
  - Organization internship posting creation with work modes (`remote`, `hybrid`, `onsite`), durations, and deadlines.
  - Student profile prerequisite guard: students with incomplete profiles are blocked from applying to internships until university and department are saved.
  - Student application pipeline with personalized cover letters, application tracking (`/my-applications`), and safe application withdrawal with confirmation dialogs.
  - Employer decision workflows (`shortlisted`, `accepted`, `rejected`) with terminal candidate locking.
- **Governance &amp; Administration**:
  - Administrative user management: search, filter by role, account activation/deactivation with self-deactivation protection, and administrative password resets.
  - Organization vetting queue: administrative approval required before corporate partners can publish internship listings.
  - Internship content moderation queue: review of submitted postings with approval, rejection with mandatory feedback notes, and administrative listing takedowns.
- **Dashboards &amp; System Hardening**:
  - Tailored dashboard views for Student, Instructor, Organization, and Administrator personas.
  - Real-time student progress tracking: urgent (due <72h), upcoming, and overdue assignment badges, and recent grade score cards.
  - In-memory rate limiting returning HTTP 429 on authentication routes with frontend cooldown countdown banner and disabled submit actions.
  - Security hardening: CSRF verification, request size limits, and security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy`).
- **Developer Automation, Seed Data &amp; CI**:
  - Cross-platform developer setup script `scripts/setup_dev.py` with version checks, database creation, hidden password input, and migration execution.
  - Idempotent demo dataset seeder `scripts/seed_demo.py` provisioning representative accounts across all roles.
  - GitHub Actions CI workflow (`.github/workflows/ci.yml`) validating backend, frontend, and database migrations on push and pull requests.
- **OpenAPI Specifications &amp; Quality Audit**:
  - Exported OpenAPI 3.1 schema specification (`docs/openapi.json`) via `scripts/export_openapi.py`.
  - Backend automated test `test_openapi_export.py` ensuring `docs/openapi.json` stays synchronized with the FastAPI application contract.
  - Full documentation suite: updated `README.md`, `docs/requirements.md` (traceability matrix), `docs/user-guide.md` (role-based walkthrough), `docs/demo-script.md` (8-10 minute presentation and 15 Q&amp;A responses), `docs/api.md`, `docs/architecture.md`, `docs/database.md`, `docs/design.md`, and `docs/security.md`.
  - Dependency and accessibility audit: pruned unused packages, removed dead type exports, validated WCAG AA color contrast (all active text/background pairs &gt;= 4.5:1), and verified explicit form labels and accessible names on all interactive elements.
- **Containerization &amp; Compose Orchestration**:
  - Multi-stage `backend/Dockerfile` using pinned `python:3.12.7-slim-bookworm` with non-root security context (`appuser:appgroup`, uid 10001), runtime dependency separation, and curl health check.
  - Multi-stage `frontend/Dockerfile` utilizing `node:20.18.0-alpine` build stage and `nginx:1.27.2-alpine` runtime with SPA fallback, gzip compression, security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`), and `/api` reverse proxy pass.
  - Container orchestration via `docker-compose.yml` linking `db` (PostgreSQL 16.4 with healthcheck and named volume), `backend` (automatic Alembic migration and uvicorn on port 8000), and `frontend` (exposed on host port 8080).
  - One-command demo database seeding via `docker compose run --rm backend python scripts/seed_demo.py`.
  - CI automation job `docker-smoke` in GitHub Actions validating container builds, Compose startup with `--wait`, health endpoints, and clean teardown.
  - Enforced strict startup ordering in `docker-compose.yml` with backend `service_healthy` condition on the frontend and 20s migration `start_period`.
  - Configured Nginx dynamic upstream resolution via Docker embedded DNS (`127.0.0.11`) and retry directives (`proxy_next_upstream`) to gracefully handle backend restarts.
  - Eliminated duplicate HTTP defensive headers on `/api` routes by letting backend headers pass through single-sourced, scoping Nginx headers exclusively to static assets, and removing deprecated `X-XSS-Protection`.
  - Explicitly negated `.env.example` and `.env.docker.example` in ignore files to guarantee template tracking.

### Changed
- Standardized FastAPI and frontend package versions to `1.0.0`.
- Excluded test-only routes from OpenAPI schema generation via `include_in_schema=False`.
