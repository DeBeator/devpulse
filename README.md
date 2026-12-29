# DevPulse

DevPulse helps freelancers and small agencies look after client GitHub repositories. It turns GitHub activity and [Vaultless](https://github.com/1FarukDev/Vaultless) secret scans into a prioritized weekly fix list and an opt-in, redacted client maintenance report.

## Stack

- Next.js 16 (App Router, `src/proxy.ts`), React 19, TypeScript
- Tailwind CSS v4 (paper & ink design tokens, Schibsted Grotesk & JetBrains Mono)
- Supabase (PostgreSQL + Auth + Row Level Security)
- GitHub App via `@octokit/rest` & `@octokit/auth-app` (read-only permissions)
- Secret scanning powered by [Vaultless](https://github.com/1FarukDev/Vaultless) by FarukDev
- Optional Gemini AI assistant (`@google/generative-ai`)
- Optional weekly email digest via Resend (`resend`)
- Unit tests via Vitest

## Local setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env.local
   ```

   Fill in your Supabase, GitHub App, `CRON_SECRET`, and optional Gemini / Resend keys. See `HANDOFF.md` for step-by-step GitHub App registration and Supabase setup.

   > You can explore the landing page (`/`), interactive demo (`/demo`), `/privacy`, and `/terms` locally without any API keys configured.

3. **Apply database migrations**

   Run all SQL files in `supabase/migrations/` (`001` through `010`) in order against your Supabase project.

   To verify migrations and RLS isolation locally against a fresh ephemeral PostgreSQL instance (requires local `initdb` / `psql`):

   ```bash
   ./scripts/test-migrations.sh
   ```

4. **Run locally**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` (or `http://localhost:3000/demo` for the no-account sample workspace).

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Background worker

Sync and security scan jobs are queued in `public.sync_jobs`. In local development, trigger a worker batch manually:

```bash
curl -X POST http://localhost:3000/api/jobs/worker \
  -H "Authorization: Bearer $CRON_SECRET"
```

See `HANDOFF.md` for production scheduling and hosting plan requirements.
