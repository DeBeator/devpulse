# DevPulse v1 — Build Handoff

Branch: `build/v1` (not pushed to `main`, not deployed, production database untouched).

---

## 1. What was done per phase

### Phase 1: Correct results
- **Health scoring (`src/lib/health/scoring.ts`, `src/app/api/repositories/[id]/health/route.ts`):** Exported `SCORE_WEIGHTS`, added `scoreSecurity()`, and wired `/api/repositories/[id]/health` to read the latest completed scan and open findings. When no completed scan exists, `security` is `null` ("Not scanned") and the remaining 6 categories are reweighted proportionally to 100% instead of inventing `50`. Fixed division-by-zero in `scoreContributors`.
- **Real README check (`src/lib/github/sync.ts`, `health/route.ts`):** Replaced hard-coded `hasReadme: true` with `octokit.repos.getReadme({ owner, repo })` and persisted `repositories.has_readme`.
- **Real PR reviews & diff stats (`src/lib/github/sync.ts`):** Switched `syncPullRequests` (and `syncCommits`) to GitHub GraphQL (with REST fallback) so `additions`, `deletions`, `changed_files`, and formal reviews (including approvals with 0 inline comments) are accurately stored instead of always `0`.
- **Checked Supabase writes (`src/lib/github/sync-service.ts`, `repositories/page.tsx`):** Every upsert/update checks `{ error }`. Repositories are marked `synced` only when every write succeeds; failures persist `sync_status = 'error'` and `sync_error` and display in the UI.
- **Safe OAuth redirect (`src/lib/auth/redirect.ts`, `src/app/auth/callback/route.ts`, `src/app/auth/signout/route.ts`, `src/proxy.ts`):** Added `sanitizeRedirectPath` accepting only same-origin single-`/` paths and rejecting `//`, backslashes, protocols, and control characters. Fixed signout to use `request.url` and HTTP `303`. Migrated root `middleware.ts` to Next.js 16 `src/proxy.ts`, protecting both `/dashboard` and `/repositories`.
- **Scanner safety & no source previews (`src/lib/security/scanner.ts`, `security-panel.tsx`, `dashboard/security/page.tsx`):** Removed `preview` storage and rendering completely (only `file_path`, `line_number`, `secret_type`, `severity` are kept). Added binary/lockfile filtering, bounded concurrency, and explicit `is_capped`/`is_partial`/`cap_reason` tracking. Partial or failed scans never resolve existing open findings.
- **Unit tests (`vitest`):** Added tests for scoring, insights, redirect validation, webhook signatures, job queue backoff/rate-limit helpers, and fix-task builder (`16` tests passing).

### Phase 2: Database
- **Fixed earlier migration (`supabase/migrations/005_webhook_events.sql`):** Added `create table if not exists public.webhook_events (...)` and made policy creation idempotent so `005` succeeds on an empty database (previously it only ran `alter table` on a nonexistent table).
- **Idempotent schema & complete RLS (`supabase/migrations/007_complete_rls_and_schema.sql`):** Made `health_scores.security` nullable, added `repositories.has_readme` & `sync_error`, added `'queued'` to `sync_status`, added `security_scans.is_capped` & `cap_reason`, dropped `security_findings.preview`, hardened `handle_new_user()` with `set search_path = ''`, and added missing RLS policies (`health_scores` insert/delete, `security_scans` select/delete, `security_findings` select/update/delete, `sync_jobs` write, and delete policies across all data tables).
- **Verified on fresh PostgreSQL 17 (`scripts/test-migrations.sh`):** Ran all migrations `001`–`010` from scratch on an empty PostgreSQL 17 cluster and verified User B cannot read, insert, or update User A's rows while User A can read and write their own rows.

### Phase 3: GitHub App
- **Migration (`supabase/migrations/008_github_app.sql`):** Dropped `github_accounts.access_token`, created `public.github_installations` with full ownership RLS, and added `repositories.installation_id`.
- **Short-lived installation tokens (`src/lib/github/app.ts`):** Uses `@octokit/auth-app` to mint short-lived installation tokens on the server. Removed `src/lib/github/token.ts` and `src/lib/github/repositories.ts`.
- **Minimal OAuth sign-in (`src/app/auth/login/route.ts`, `auth/callback/route.ts`):** Reduced Supabase GitHub login scopes to `read:user user:email` (removed `repo` scope) and stopped storing `provider_token`.
- **Server-verified connect (`src/app/api/repositories/connect/route.ts`):** Accepts only `{ repository_id, installation_id }`, verifies user ownership of the installation and repo accessibility on GitHub, and reads all authoritative repository metadata from GitHub.
- **App webhook (`src/app/api/webhooks/github/route.ts`):** Handles `push`, `pull_request`, `pull_request_review`, `issues`, `release`, `installation`, and `installation_repositories`, and updates **all** connected users' repository rows when multiple users monitor the same repo. Deprecated legacy per-repo `/api/repositories/[id]/webhook` (`410 Gone`).
- **Reinstall UX:** Added a clear **"Reinstall to continue"** banner on `/dashboard` and `/repositories` when legacy OAuth repos (`installation_id IS NULL`) or missing installations are detected.

### Phase 4: Reliable sync
- **Migration (`supabase/migrations/009_sync_jobs_queue.sql`):** Extended `public.sync_jobs` with `job_type`, `attempts`, `max_attempts`, `next_run_at`, `locked_at`, `locked_by`, `cursor`, and added `claim_next_sync_job()` using `FOR UPDATE SKIP LOCKED` with stale-lock reclamation.
- **Resumable queue worker (`src/lib/jobs/queue.ts`, `src/app/api/jobs/worker/route.ts`):** Moves sync and security scan execution out of web requests into step-based resumable batches (`commits` → `pull_requests` → `issues` → `releases_and_meta`) with exponential backoff and GitHub rate-limit deferral.
- **UI states:** Displayed `Queued`, `Running`, `Failed` (with error message), and `Last synced` across `/repositories`, `/dashboard/[id]`, and `SecurityPanel`.

### Phase 5: The product
- **Migration (`supabase/migrations/010_product_features.sql`):** Added `fix_tasks`, `client_reports`, `profiles.weekly_digest_enabled`, `profiles.digest_unsubscribe_token`, and `ai_usage_logs` with full ownership RLS.
- **Weekly fix list (`src/lib/tasks/builder.ts`, `src/components/fix-list.tsx`, `/api/repositories/[id]/tasks`):** Converts score deductions, findings, stale PRs/issues, missing README, and insights into severity-ordered tasks with direct GitHub links and Done/Dismiss/Reopen controls.
- **Disconnect & delete account (`/api/repositories/[id]`, `/api/account`, `/dashboard/settings`):** In-page confirmations that cascade-delete all repository data or the entire user account.
- **Client reports (`/report/[token]`, `/api/repositories/[id]/report`, `src/components/client-report-view.tsx`):** Opt-in, unguessable (`32`-byte `base64url`), revocable, expiring share links with `noindex` metadata. Strictly excludes secret values, finding file paths, commit messages, and contributor emails.
- **Weekly email digest (`/api/settings/digest`, `/api/digest/unsubscribe`, `/api/cron/digest`):** Opt-in Resend digest behind `RESEND_API_KEY` with one-click unsubscribe and `List-Unsubscribe` header.
- **Public `/demo`:** Interactive sample workspace across 3 realistic client repos with zero DB writes or AI calls.
- **AI assistant hardening (`/api/repositories/[id]/ai`, `src/lib/ai/context.ts`):** Added 20 req/hr per-user rate limit, 2,000-char input limit, turn-order sanitization, `<untrusted_repository_data>` prompt-injection boundary, and configurable `GEMINI_MODEL` (default `gemini-2.5-flash`). Fixed broken `hsl(var(--...))` Recharts colors in `analytics/page.tsx`.

### Phase 6: Landing page rebuild
- Rebuilt `src/app/page.tsx` from scratch as a modular Server Component using paper (`#FAFBFC`), ink (`#14202B`), cobalt (`#2447D8`), and status-only red/amber/green tokens with a matching dark theme, `Schibsted Grotesk` + `JetBrains Mono` via `next/font/google`, thin rules, and reduced-motion/focus-visible support.
- Removed `public/hero-bg.mp4`.
- Built all 6 sections in order, including the interactive hero sample report using `<FixList interactiveSelection />` and the sample client report using `<ClientReportView />`, pulling true category weights directly from `SCORE_WEIGHTS`.
- Added Open Graph metadata + `src/app/opengraph-image.tsx`, plus draft `/privacy` and `/terms` pages for legal review.

---

## 2. Manual steps in order

1. **Apply database migrations**
   Apply `supabase/migrations/001_initial_schema.sql` through `010_product_features.sql` to your Supabase database (for an existing production DB, run `007`, `008`, `009`, `010` — all are written idempotently).
2. **Register the GitHub App**
   In GitHub → *Settings → Developer settings → GitHub Apps → New GitHub App*:
   - **GitHub App name:** e.g. `DevPulse` (note the URL slug for `NEXT_PUBLIC_GITHUB_APP_SLUG`)
   - **Homepage URL:** `https://<your-domain>`
   - **Callback URL (User authorization):** `https://<your-supabase-ref>.supabase.co/auth/v1/callback`
   - **Setup URL (redirect after install):** `https://<your-domain>/api/github/installations/callback`
   - **Webhook URL:** `https://<your-domain>/api/webhooks/github`
   - **Webhook secret:** generate a strong random secret and set it as `GITHUB_WEBHOOK_SECRET`
   - **Repository permissions (all read-only):**
     - Metadata: `Read-only`
     - Contents: `Read-only`
     - Pull requests: `Read-only`
     - Issues: `Read-only`
   - **Account permissions:**
     - Email addresses: `Read-only`
   - **Subscribe to events:** `Push`, `Pull request`, `Pull request review`, `Issues`, `Release`, `Installation` (automatic), `Installation repositories` (automatic)
   - Generate and download a **Private key (.pem)** and set `GITHUB_APP_ID` and `GITHUB_APP_PRIVATE_KEY` (with newlines escaped as `\n`).
3. **Update Supabase GitHub Auth provider**
   In Supabase Dashboard → *Authentication → Providers → GitHub*, replace the old OAuth App Client ID and Client Secret with the **GitHub App's Client ID and Client Secret**.
4. **Configure environment variables** in Vercel / hosting provider (see Section 3).
5. **Configure background worker & digest schedules**
   - **`POST /api/jobs/worker`** (header `Authorization: Bearer $CRON_SECRET`): trigger **every 1–5 minutes** so queued syncs and security scans complete promptly in small batches.
     - **Hosting plan note:** Vercel Hobby only allows daily crons in `vercel.json`. To run every 1–5 minutes, either use **Vercel Pro** (add a `*/2 * * * *` cron in `vercel.json`) or use a free external scheduler (such as a GitHub Actions `schedule` workflow or cron-job.org) calling `POST https://<your-domain>/api/jobs/worker` with `Authorization: Bearer $CRON_SECRET`.
   - **`GET /api/cron/sync`** (daily at 02:00 UTC, already in `vercel.json`): enqueues daily incremental syncs for all installed repos.
   - **`GET /api/cron/digest`** (weekly, e.g. Mondays 08:00 UTC): triggers the opt-in Resend email digest.
6. **Review draft legal pages**
   Review and customize `/privacy` (`src/app/privacy/page.tsx`) and `/terms` (`src/app/terms/page.tsx`) with your legal entity/contact details before public launch.

---

## 3. Environment variables (`.env.example`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Yes | Canonical app URL for OG metadata, share links, and digest links |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase publishable anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only service role key (webhooks, job worker, public client reports, account deletion) |
| `GITHUB_APP_ID` | Yes (for sync/scans) | Numeric GitHub App ID |
| `GITHUB_APP_PRIVATE_KEY` | Yes (for sync/scans) | PEM private key (with `\n` escapes) for minting installation tokens |
| `NEXT_PUBLIC_GITHUB_APP_SLUG` | Yes (for install UI) | GitHub App slug used to build the install URL |
| `GITHUB_WEBHOOK_SECRET` | Yes (for webhooks) | HMAC-SHA256 secret verifying GitHub webhook payloads |
| `CRON_SECRET` | Yes (for cron/worker) | Bearer token authenticating `/api/jobs/worker`, `/api/cron/sync`, and `/api/cron/digest` |
| `GEMINI_API_KEY` | Optional | Enables the repository AI assistant (returns 503 cleanly if unset) |
| `GEMINI_MODEL` | Optional | Overrides Gemini model ID (defaults to `gemini-2.5-flash`) |
| `RESEND_API_KEY` | Optional | Enables weekly email digests (skipped cleanly if unset) |
| `RESEND_FROM_EMAIL` | Optional | Sender address verified in Resend |

---

## 4. What was tested vs. could not be tested

### Verified in this run
- **Verified in this run:**
  - **Migrations, RLS & attack suite:** All 11 migrations (`001`–`011`) applied from scratch on an empty PostgreSQL 17 cluster via `./scripts/test-migrations.sh`, confirming zero migration errors, strict User A vs. User B RLS isolation, blocked browser/`anon` inserts & updates on server-managed tables, and blocked `anon`/`authenticated` execution of `claim_next_sync_job` (allowed for `service_role` only).
  - **Static, unit tests & build trace:** `npm run lint` (0 errors, 0 warnings), `npm run typecheck` (0 errors), `npm test` (8 test suites, 20 tests passed including User B installation-hijack and Vaultless direct import tests), `npm run build` (clean build), and verified `node_modules/vaultless/dist/scanner.js` appears in `.next/server/app/api/jobs/worker/route.js.nft.json` and `.next/server/app/api/cron/sync/route.js.nft.json`.
- **Production server boot:** Verified `npm run start -- -p 3000` boots cleanly with Next.js 16.3.0.

### Could not be tested locally (and why)
- **Browser rendering & screenshots (`/` and `/demo` at 360px / 768px / 1440px, light & dark):** The browser tool could not connect to Chrome because `/home/debeator/.config/google-chrome/DevToolsActivePort` was not present (Chrome remote debugging not enabled). Enable remote debugging at `chrome://inspect/#remote-debugging` and re-run browser QA to capture screenshots.
- **Live GitHub App OAuth / installation flow, live webhook delivery, and live GraphQL sync:** No GitHub App credentials or live Supabase instance were provided in this environment.
- **Live Vaultless scan against a real GitHub repo:** Requires a live installation token; additionally, note that `vaultless@1.0.3` has a non-standard `package.json` entry which required a runtime dynamic import (`/* webpackIgnore: true */ /* @vite-ignore */`) — test a real scan once the GitHub App is connected.
- **Live Gemini AI replies and Resend email delivery:** No `GEMINI_API_KEY` or `RESEND_API_KEY` were provided; both are guarded behind env checks.
- **Account deletion (`supabase.auth.admin.deleteUser`):** Requires a live Supabase Auth service.

---

## 5. Decisions & known risks

- **Vaultless package tracing (`next.config.ts`, `src/lib/security/scanner.ts`):** Statically imported `vaultless/dist/scanner.js`, added `serverExternalPackages: ["vaultless"]`, and configured `outputFileTracingIncludes` for `/api/jobs/worker`, `/api/cron/sync`, and `/api/repositories/[id]/security/scan`. Verified `node_modules/vaultless/dist/scanner.js` is present in the Next.js `.nft.json` build traces.
- **GitHub App installation ownership verification (`src/lib/github/user-installations.ts`):** Both `/api/github/installations/callback` and `/api/repositories/connect` now verify live via `GET /user/installations` using the signed-in user's short-lived GitHub token (stored only in an `httpOnly` cookie, never in the database) before allowing installation linkage or repository connect.
- **Server-only DB writes & RPC lockdown (`supabase/migrations/011_lockdown_server_writes_and_rpc.sql`):** Browser `INSERT`/`UPDATE`/`DELETE` policies are revoked on `github_installations`, `repositories`, `sync_jobs`, synced data tables, scan/finding tables, `health_scores`, and `insights`; all server routes verify ownership and write via `service_role`. `claim_next_sync_job` execute permission is revoked from `PUBLIC`, `anon`, and `authenticated` and granted to `service_role` only.
- **Vercel Hobby cron cadence:** Because Vercel Hobby limits `vercel.json` crons to once daily, we kept only `/api/cron/sync` in `vercel.json` so deployments won't be rejected on Hobby. Set up a 1–5 minute trigger for `/api/jobs/worker` before onboarding users.
- **Draft legal pages:** `/privacy` and `/terms` are accurate drafts based on the codebase and are clearly labelled as drafts for your review.
