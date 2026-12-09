import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { expect } from 'vitest'

const migrationsDir = new URL('../../supabase/migrations/', import.meta.url)
/** Migrations that existed before findings was renamed. */
const LEGACY_MIGRATIONS = 3

function uuid(suffix: string): string {
  return `00000000-0000-0000-0000-${suffix.padStart(12, '0')}`
}

export const ALICE = uuid('a')
export const BOB = uuid('b')

export const ids = {
  alice: { user: ALICE, audit: uuid('a1'), page: uuid('a2'), issue: uuid('a3'), fix: uuid('a4') },
  bob: { user: BOB, audit: uuid('b1'), page: uuid('b2'), issue: uuid('b3'), fix: uuid('b4') },
} as const

export const SEEDED_AT = '2026-01-01T00:00:00Z'

export type Role = 'anon' | 'authenticated' | 'service_role'

/**
 * Applies the legacy migrations, seeds data under the old schema, then applies
 * the remaining migrations, so that every run also exercises the upgrade path.
 */
export async function createDatabase(): Promise<PGlite> {
  const db = new PGlite()
  await db.exec(await readFile(new URL('./supabase-stub.sql', import.meta.url), 'utf8'))

  const files = (await readdir(migrationsDir)).filter(file => file.endsWith('.sql')).sort()
  const apply = async (names: string[]) => {
    for (const name of names) {
      await db.exec(await readFile(new URL(name, migrationsDir), 'utf8'))
    }
  }

  await apply(files.slice(0, LEGACY_MIGRATIONS))

  await db.query(
    `insert into auth.users (id, raw_user_meta_data) values ($1, $2), ($3, null)`,
    [ALICE, JSON.stringify({ display_name: 'a'.repeat(150) }), BOB],
  )
  // A bucket that was loosened by hand must be locked down again.
  await db.exec(
    `update storage.buckets
     set public = true, file_size_limit = null, allowed_mime_types = null
     where id = 'screenshots'`,
  )
  for (const [name, row] of Object.entries(ids)) {
    await db.exec(`
      insert into public.audits (id, user_id, url, created_at)
      values ('${row.audit}', '${row.user}', 'https://${name}.example', '${SEEDED_AT}');
      insert into public.audit_pages (id, audit_id, url, desktop_screenshot_path, created_at)
      values ('${row.page}', '${row.audit}', 'https://${name}.example/',
        '${row.audit}/desktop.png', '${SEEDED_AT}');
      insert into public.findings
        (id, audit_id, page_id, category, severity, source, confidence,
         title, description, evidence, recommendation, fingerprint, created_at)
      values ('${row.issue}', '${row.audit}', '${row.page}', 'seo', 'high', 'verified', 'high',
        'Missing title', 'The page has no title.', '{}', 'Add a title.', '${name}-1', '${SEEDED_AT}');
    `)
  }

  await apply(files.slice(LEGACY_MIGRATIONS))

  for (const row of Object.values(ids)) {
    await db.exec(`
      insert into public.generated_fixes
        (id, audit_id, issue_id, language, fixed_code, explanation, model, prompt_version)
      values ('${row.fix}', '${row.audit}', '${row.issue}', 'html', '<title>Home</title>',
        'Adds a title.', 'test-model', 'v1');
      insert into public.audit_usage (user_id, audit_id, kind, operation, model, input_tokens)
      values ('${row.user}', '${row.audit}', 'ai_request', 'code_fix', 'test-model', 10);
    `)
  }

  return db
}

export async function rows<T = Record<string, unknown>>(
  db: PGlite,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows
}

export async function count(db: PGlite, table: string, where = 'true'): Promise<number> {
  const [row] = await rows<{ total: number }>(
    db,
    `select count(*)::int as total from public.${table} where ${where}`,
  )
  return row!.total
}

/** Must be called inside a transaction: the savepoint keeps it usable. */
export async function expectError(db: PGlite, sql: string, pattern: RegExp): Promise<void> {
  await db.exec('savepoint expected_error')
  try {
    await expect(db.query(sql)).rejects.toThrow(pattern)
  }
  finally {
    await db.exec('rollback to savepoint expected_error')
  }
}

export async function asRole<T>(
  db: PGlite,
  role: Role,
  userId: string,
  run: () => Promise<T>,
): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId])
  await db.exec(`set role ${role}`)
  try {
    return await run()
  }
  finally {
    await db.exec('reset role')
  }
}
