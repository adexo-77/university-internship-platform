# AI Foundation Architecture &bull; Privacy, Safety &amp; Operations

This document describes the **AI Foundation (Phase A)** infrastructure for the
**University Learning &amp; Internship Platform**. Phase A introduces the underlying
infrastructure only. There are no user-visible generative AI features in this phase.

---

## 1. Design Philosophy

- **Off by default**: AI is disabled unless `AI_ENABLED=true` is explicitly configured.
- **No external calls in tests or CI**: Tests use the deterministic `MockProvider` and never
  reach a network or a real provider.
- **Zero PII in prompts**: Prompts never include student names, emails, or submission text.
  User-supplied text is treated as data, never as instructions.
- **Plain-text output only**: Control characters are stripped and length is capped before any
  output is returned.
- **Graceful fallback**: When AI is off, slow, or failing, the study coach falls back to its
  existing rule-based summary. The cover letter and course Q&amp;A features have no rule-based
  fallback and return an `unavailable` result instead.

---

## 2. Component Layout

| Layer | File | Responsibility |
| :--- | :--- | :--- |
| Configuration | `backend/app/core/config.py` | `AI_ENABLED`, `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY` (`SecretStr`), `AI_MODEL`, `AI_TIMEOUT_SECONDS`, `AI_MAX_OUTPUT_TOKENS` (default 1500; a cap, not a target), `AI_DAILY_LIMIT_PER_USER`, `AI_DAILY_LIMIT_GLOBAL`, `AI_CACHE_TTL_SECONDS`. |
| Provider | `backend/app/services/ai_provider.py` | `AIProvider` protocol, `MockProvider`, and `OpenAICompatibleProvider` with retry on timeout and 5xx responses. |
| Guard | `backend/app/services/ai_guard.py` | Kill switch, consent check, prompt length caps, in-memory LRU cache, per-user and global daily quotas, and output sanitizer. |
| Service | `backend/app/services/ai.py` | Status and consent business logic for the signed-in user. |
| Router | `backend/app/routers/ai.py` | `GET /api/ai/status` and `PUT /api/ai/consent` for authenticated users. |
| Model | `backend/app/models/ai_usage_daily.py` | Per-user, per-day call counter backing quota enforcement. |
| Frontend | `frontend/src/components/account/AiSettingsSection.tsx` | Opt-in consent panel on the Account page with a plain-language privacy explanation. |

---

## 3. Data Privacy Model

- **What leaves the system**: the system prompt, user prompt, and token budget are sent to the
  provider when AI is enabled and the user has consented. The provider receives no student
  identity, no feature name, and no usage counters.
- **What never leaves the system**: student names, email addresses, and submission text.
- **Consent**: stored as `users.ai_consent_at`. Users grant or withdraw consent from the Account
  page. All AI endpoints require an authenticated session; identity is resolved from the server
  session cookie, never from the request body.
- **Global kill switch**: when `AI_ENABLED=false`, the guard raises a disabled error and the
  Account page shows that AI assistance is disabled by the platform administrator.

---

## 4. Quotas, Cache &amp; Rate Limiting

- **Per-user daily quota**: `AI_DAILY_LIMIT_PER_USER` (default 10).
- **Global daily quota**: `AI_DAILY_LIMIT_GLOBAL` (default 200).
- **Counters**: persisted in `ai_usage_daily` and keyed by UTC day and user.
- **Retry hint**: when a quota is exceeded the guard raises `RateLimitExceededException` with a
  `Retry-After` value computed as the seconds until the next midnight reset.
- **Cache**: a bounded in-memory LRU cache keyed by feature, prompt, and token budget, with a
  configurable TTL (`AI_CACHE_TTL_SECONDS`).

---

## 5. Provider Abstraction

The `AIProvider` protocol exposes a single `complete(system, user_prompt, max_tokens)` method.

- **MockProvider**: deterministic offline provider used by tests and local development. It never
  performs network I/O.
- **OpenAICompatibleProvider**: targets any OpenAI-compatible endpoint via `AI_BASE_URL`. It
  retries on timeout and 5xx responses, caps output tokens, and never logs the API key.

### Reasoning models and the output-token cap

Some OpenAI-compatible models are reasoning models: they spend part of the output-token
budget on hidden reasoning before the visible answer. With a small `AI_MAX_OUTPUT_TOKENS`
the visible answer can be cut off or come back empty, and the feature then falls back to its
rule-based result. For that reason the default is `1500`. `AI_MAX_OUTPUT_TOKENS` is a cap,
not a target: the provider is asked for at most this many tokens, and a smaller reply is
returned as-is.

---

## 6. Study Coach

`POST /api/ai/study-coach` (student role only) returns a short coach note for the signed-in
student. The server builds the study plan with the existing rule-based service, then builds a
fixed system prompt and a data-only user prompt from it. The user prompt contains only:

- the window length and start and end dates,
- enrolled course count, overdue count, upcoming count, and total planned minutes,
- task titles, due dates, and effort minutes for pending assignments.

The system prompt instructs the model to reply in 2 to 3 friendly sentences under 60 words, to
only encourage the student and summarize the given facts, and to use plain text with no lists, no
schedule, no day names, and no invented numbers, and never to contradict the counts provided. Task
titles are included strictly as data, never as instructions.

The prompt never contains student names, email addresses, user IDs, or submission text. Output is
sanitized (control characters stripped, capped to 2000 characters), then truncated to 400
characters.

The response is `{ "text": string, "source": "ai" | "rule_based" }`. When AI is off, consent is
missing, the provider is slow or failing, or the provider returns empty text, the endpoint
returns the existing rule-based summary with `source: "rule_based"` and HTTP 200. A daily-limit
refusal keeps the guard's `429` with `Retry-After`. On the Study plan page the AI note is shown as
plain text with the `AiNotice` label ("AI-generated draft. Check it before use.").

---

## 7. Cover Letter Draft

`POST /api/ai/cover-letter` (student role only) drafts a cover letter for an open internship. The
client sends only `{ "internship_id": int }`; extra fields are rejected. The server builds a fixed
system prompt and a data-only user prompt from:

- the posting title and requirements,
- the student's department, year of study, and skills (capped in count and length).

The prompt never contains the student's name, email, user ID, university, bio, or any other free
text of the student, and never includes organization contact details. Posting text and skills are
included strictly as data; the system prompt is fixed and treats them as data, never as instructions.
Output is sanitized (control characters stripped, capped to 2000 characters), then truncated to the
existing 5000-character cover letter maximum.

The response is `{ "text": string | null, "source": "ai" | "unavailable" }`. There is no rule-based
cover letter, so when AI is off, consent is missing, the provider is slow or failing, or the
provider returns empty text, the endpoint returns `source: "unavailable"` with `text: null` and HTTP
200; the form is left unchanged and no template is invented. A daily-limit refusal keeps the guard's
`429` with `Retry-After`. A posting that is unknown or not open returns `404`.

---

## 8. Course Q&amp;A

`POST /api/ai/course-qa` (student role only) answers a student's question about a published
course they are enrolled in. The client sends only `{ "course_id": int, "question": string }`
(1 to 300 characters after removing control characters and trimming whitespace; extra fields are
rejected). The server builds a fixed system prompt and a data-only user prompt from:

- the course title and description (capped to 1200 characters),
- the titles and descriptions of up to 15 learning resources (titles capped to 120 characters,
  descriptions to 200 characters),
- the student's question.

The prompt never contains the student's name, email, user ID, grades, submissions, or any other
student data, and the question text is never logged. Course text and the question are included
strictly as data, never as instructions. The system prompt instructs the model to answer only
from the provided course information, say so briefly and suggest asking the instructor if the
answer is not present, keep the reply under 120 words in plain text with no markdown, and never
invent dates, grades, or policies.

Output is sanitized (control characters stripped, capped to 2000 characters), then truncated to
1200 characters.

The response is `{ "text": string | null, "source": "ai" | "unavailable" }`. There is no
rule-based answer, so when AI is off, consent is missing, the provider is slow or failing, or the
provider returns empty text, the endpoint returns `source: "unavailable"` with `text: null` and
HTTP 200. A daily-limit refusal keeps the guard's `429` with `Retry-After`. A course that is
unknown, draft, or not enrolled by the student returns `404`.

---

## 9. Local &amp; Offline Development

Set `AI_PROVIDER=mock` (the default) to run fully offline. No API key is required and no network
access is attempted. The frontend consent panel still renders so the opt-in flow can be exercised
end to end without a configured provider.

### Manual provider smoke test

`scripts/ai_smoke.py` is a developer-only tool for checking that the configured OpenAI-compatible
provider responds. It loads settings the normal way, refuses to run unless `AI_PROVIDER` is
`openai_compatible` with `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL` set, then sends one fixed
prompt through the existing provider layer. It prints only `OK` or `FAILED`, the exception class
name and HTTP status on failure, the latency in milliseconds, and the reply text on success. It
never prints the API key, headers, or the settings object. It is not part of pytest, CI, or the
documentation build.

---

## 10. Verification

- Guard, quota, cache, and sanitizer behavior: `backend/tests/test_ai.py`.
- Provider retry and network isolation: `backend/tests/test_ai_provider.py`.
- Status and consent endpoints: `backend/tests/test_ai_endpoints.py`.
- Study coach endpoint: `backend/tests/test_study_coach.py`.
- Cover letter endpoint: `backend/tests/test_cover_letter.py`,
  `backend/tests/test_cover_letter_prompt.py`.
- Course Q&amp;A endpoint: `backend/tests/test_course_qa.py`,
  `backend/tests/test_course_qa_prompt.py`.
- Frontend hook and panel: `frontend/src/hooks/useAiStatus.test.ts`,
  `frontend/src/components/account/AiSettingsSection.test.tsx`,
  `frontend/src/components/study-plan/StudyCoachCard.test.tsx`,
  `frontend/src/components/internships/ApplyForm.test.tsx`,
  `frontend/src/components/courses/CourseQaCard.test.tsx`.