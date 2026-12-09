# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Database

The schema lives in `supabase/migrations/` and is applied in file name order.

| Table | Contents |
|---|---|
| `profiles` | One row per auth user, created by a trigger |
| `audits` | Audit requests, status and scores |
| `audit_pages` | Crawled pages and screenshot paths |
| `audit_issues` | Verified issues and AI observations, marked by `source` |
| `generated_fixes` | AI-generated code fixes for an issue |
| `audit_usage` | Append-only ledger of created audits and AI requests (tokens, estimated cost) |
| `audit_jobs` | Internal job queue, filled by a trigger on `audits` |

A trigger on `audits` also writes the `audit_created` row to `audit_usage`. Usage rows outlive their audit (`audit_id` becomes null) and are removed only when the auth user is deleted. AI requests must be recorded by the server.

### Access model

Row Level Security is enabled on every table.

| Table | `anon` | `authenticated` (own data only) | `service_role` |
|---|---|---|---|
| `profiles`, `audits`, `audit_pages`, `audit_issues`, `generated_fixes` | none | select, insert, update, delete | select, insert, update, delete |
| `audit_usage` | none | select | select, insert |
| `audit_jobs` | none | none | select, insert, update, delete |

- "Own data" means `profiles.id` or `audits.user_id` equals `auth.uid()`. Child tables are checked through the ownership of their audit.
- Anonymous users have no table access. Public reports must be served by a server route.
- Screenshots are stored in the private `screenshots` bucket. Clients have no storage policies; the server hands out signed URLs after checking ownership.
- New tables and functions created by the `postgres` role are not exposed to `anon` or `authenticated`. A migration that adds one must enable RLS and grant access explicitly.
- The service role bypasses RLS. **Server code must check ownership itself** and derive the user id from the verified session, never from the request body.
- The Supabase service role key stays server-side only. Never expose it to the browser, to public runtime config or to pages opened by the crawler.

### Rules for the server and the worker

Signed-in users can write their own rows directly through the Supabase API, bypassing the application server. The database constraints are only defense in depth.

- **Do not trust client-writable columns**, including `url`, `status`, `error_code`, scores, `scoring_version`, `share_token`, timestamps and screenshot paths. Issues and fixes can also be edited or invented by their owner.
- Validate every URL (including SSRF checks) at the moment it is fetched, not only when the audit is created. It can change after the job is queued.
- Track processing state in `audit_jobs`, which users cannot access.
- Generate share tokens on the server with a cryptographically secure generator, and never reuse one. Users cannot set `share_token`, only clear it. The rest of a shared audit is still user-writable, so a public report must not present it as verified.
- Delete screenshots from storage when an audit or user is deleted. Cascades do not remove files.
- A user can delete an audit while an AI request is running. If recording usage then fails with a foreign key violation (`23503`), insert the row again with `audit_id` set to null.
- Check that a screenshot path belongs to an audit owned by the requester before signing it.
- **Derive usage limits from `audit_usage`**, never by counting `audits`, which users can delete. Because users can insert audits directly, the limit must also be enforced before a queued job is processed, not only in the API route.

### Audit guards

Enforced by triggers on `audits`:

- Audits inserted by users always get a server-generated `id`, which they cannot change.
- Each user can have at most 3 queued or running audits and create at most 20 audits per rolling 24 hours. This applies to the service role too. The insert fails with the message `audit_limit_active` or `audit_limit_daily`, which API routes should map to `429`.

The worker must move jobs to `done` or `failed`, otherwise they keep counting as active. These limits do not cover AI requests or the number of pages, issues and fixes.

### Applying migrations locally

Requires a running Docker installation. The [Supabase CLI](https://supabase.com/docs/guides/cli) runs through `npx`.

```bash
npx supabase init                    # once, creates supabase/config.jsonc
npx supabase start                   # starts the local stack
npx supabase db reset                # WARNING: erases all local data
npx supabase migration list --local  # shows the applied migrations
```

`db reset` recreates the local database from the migrations. Do not run it if you need the local data.

### Applying migrations to a remote project

> **Warning:** do not push to production without explicit approval. Check which project is linked, review the dry run, and apply to a development project first.

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push --dry-run
npx supabase db push
```

A migration fails without changes if existing rows violate a new constraint. Fix the data deliberately; do not remove the constraint.

### Tests

```bash
npm run test
```

The integration tests apply the migrations to [PGlite](https://pglite.dev) with a minimal stub of the Supabase `auth` and `storage` schemas (`tests/integration/supabase-stub.sql`). Data is seeded before the later migrations run, so the upgrade path is covered too. PGlite may run a newer PostgreSQL version than Supabase, so these tests do not replace verification against a real Supabase project.
