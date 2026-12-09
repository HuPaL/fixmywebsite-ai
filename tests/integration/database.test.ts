import type { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  ALICE,
  BOB,
  SEEDED_AT,
  asRole,
  count,
  createDatabase,
  expectError,
  ids,
  rows,
} from './helpers'

const { alice, bob } = ids

let db: PGlite

beforeAll(async () => {
  db = await createDatabase()
}, 60_000)

afterAll(async () => {
  await db.close()
})

// Every test runs in its own transaction, so tests cannot affect each other.
beforeEach(async () => {
  await db.exec('begin')
})

afterEach(async () => {
  await db.exec('rollback')
})

describe('upgrade from the original schema', () => {
  it('keeps existing findings as audit issues', async () => {
    const result = await rows(
      db,
      `select id, page_id, source, title, updated_at = created_at as backfilled
       from public.audit_issues order by id`,
    )
    expect(result).toEqual([
      { id: alice.issue, page_id: alice.page, source: 'verified', title: 'Missing title', backfilled: true },
      { id: bob.issue, page_id: bob.page, source: 'verified', title: 'Missing title', backfilled: true },
    ])
  })

  it('leaves no object named after findings', async () => {
    const result = await rows(
      db,
      `select relname as name from pg_class where relname like '%finding%'
       union all select conname from pg_constraint where conname like '%finding%'
       union all select typname from pg_type where typname like '%finding%'
       union all select polname from pg_policy where polname ilike '%finding%'`,
    )
    expect(result).toEqual([])
  })

  it('renames the enums, indexes and keys', async () => {
    const result = await rows<{ name: string }>(
      db,
      `select typname as name from pg_type where typname like 'issue\\_%'
       union all select relname from pg_class where relname like 'audit\\_issues\\_%idx'
       union all select conname from pg_constraint
         where conname in ('audit_issues_pkey', 'audit_issues_page_id_audit_id_fkey',
                           'audit_issues_id_audit_id_key', 'audits_id_user_id_key')`,
    )
    expect(result.map(row => row.name).sort()).toEqual([
      'audit_issues_audit_id_severity_idx',
      'audit_issues_id_audit_id_key',
      'audit_issues_page_id_audit_id_fkey',
      'audit_issues_page_id_idx',
      'audit_issues_pkey',
      'audits_id_user_id_key',
      'issue_category',
      'issue_confidence',
      'issue_severity',
      'issue_source',
    ])
  })

  it('creates the expected indexes', async () => {
    const result = await rows<{ indexname: string, indexdef: string }>(
      db,
      `select indexname, indexdef from pg_indexes where schemaname = 'public'`,
    )
    const indexes = new Map(result.map(row => [row.indexname, row.indexdef]))

    expect(indexes.get('generated_fixes_issue_id_created_at_idx')).toContain('(issue_id, created_at DESC)')
    expect(indexes.get('generated_fixes_audit_id_idx')).toContain('(audit_id)')
    expect(indexes.get('audit_usage_user_id_kind_created_at_idx')).toContain('(user_id, kind, created_at)')
    expect(indexes.get('audit_usage_audit_id_idx')).toContain('(audit_id)')
    expect(indexes.get('audit_usage_audit_created_key')).toMatch(/UNIQUE .*WHERE \(kind = 'audit_created'/)
    expect(indexes.get('audit_jobs_running_locked_at_idx')).toMatch(/\(locked_at\) WHERE \(status = 'running'/)
  })

  it('backfills one usage row per existing audit with its creation time', async () => {
    expect(
      await count(db, 'audit_usage', `kind = 'audit_created' and created_at = '${SEEDED_AT}'`),
    ).toBe(2)
  })

  it('locks down an already existing screenshots bucket', async () => {
    const result = await rows(db, `select * from storage.buckets where id = 'screenshots'`)
    expect(result).toEqual([
      {
        id: 'screenshots',
        name: 'screenshots',
        public: false,
        file_size_limit: 10485760,
        allowed_mime_types: ['image/png', 'image/jpeg', 'image/webp'],
      },
    ])
  })
})

describe('triggers', () => {
  it('creates a profile with a truncated display name', async () => {
    expect(await count(db, 'profiles')).toBe(2)
    expect(await count(db, 'profiles', `id = '${ALICE}' and char_length(display_name) = 100`)).toBe(1)
  })

  it.each(['authenticated', 'service_role'] as const)(
    'creates exactly one job and one usage row when %s inserts an audit',
    async (role) => {
      const audit = await asRole(db, role, ALICE, async () => {
        const [row] = await rows<{ id: string }>(
          db,
          `insert into public.audits (user_id, url) values ($1, 'https://new.example') returning id`,
          [ALICE],
        )
        return row!.id
      })

      expect(await count(db, 'audit_jobs', `audit_id = '${audit}' and status = 'queued'`)).toBe(1)
      expect(await count(db, 'audit_usage', `audit_id = '${audit}'`)).toBe(1)
      expect(
        await count(db, 'audit_usage', `audit_id = '${audit}' and user_id = '${ALICE}' and kind = 'audit_created'`),
      ).toBe(1)
    },
  )

  it('ignores a backdated audit creation time in the usage ledger', async () => {
    const [created] = await asRole(db, 'authenticated', ALICE, () => rows<{ id: string }>(
      db,
      `insert into public.audits (user_id, url, created_at)
       values ('${ALICE}', 'https://old.example', '2000-01-01') returning id`,
    ))
    const audit = created!.id

    expect(await count(db, 'audit_usage', `audit_id = '${audit}' and created_at = now()`)).toBe(1)
  })

  it('runs the audit triggers as security definer with an empty search path', async () => {
    const result = await rows(
      db,
      `select proname, prosecdef, proconfig from pg_proc
       where proname in ('enqueue_audit_job', 'record_audit_usage') order by proname`,
    )
    expect(result).toEqual([
      { proname: 'enqueue_audit_job', prosecdef: true, proconfig: ['search_path=""'] },
      { proname: 'record_audit_usage', prosecdef: true, proconfig: ['search_path=""'] },
    ])
  })

  it.each([
    ['profiles', 'id', ALICE],
    ['audits', 'id', alice.audit],
    ['audit_pages', 'id', alice.page],
    ['audit_issues', 'id', alice.issue],
    ['generated_fixes', 'id', alice.fix],
    ['audit_jobs', 'audit_id', alice.audit],
  ])('refreshes updated_at on %s', async (table, column, value) => {
    await db.exec(`update public.${table} set updated_at = '2000-01-01' where ${column} = '${value}'`)

    expect(await count(db, table, `${column} = '${value}' and updated_at = now()`)).toBe(1)
  })
})

const insertAudit = (url: string) =>
  `insert into public.audits (user_id, url) values ('${ALICE}', '${url}')`
const updateAudit = (set: string) => `update public.audits set ${set} where id = '${alice.audit}'`
const updatePage = (set: string) => `update public.audit_pages set ${set} where id = '${alice.page}'`
const updateIssue = (set: string) => `update public.audit_issues set ${set} where id = '${alice.issue}'`
const updateJob = (set: string) => `update public.audit_jobs set ${set} where audit_id = '${alice.audit}'`
const updateFix = (set: string) => `update public.generated_fixes set ${set} where id = '${alice.fix}'`

function insertUsage(values: Record<string, string>): string {
  const row = {
    user_id: `'${ALICE}'`,
    kind: `'ai_request'`,
    operation: `'code_fix'`,
    model: `'test-model'`,
    ...values,
  }
  return `insert into public.audit_usage (${Object.keys(row)}) values (${Object.values(row)})`
}

const createdUsage = (values: Record<string, string>) =>
  insertUsage({ kind: `'audit_created'`, operation: 'null', model: 'null', ...values })

const check = (name: string) => new RegExp(`check constraint "${name}"`)

describe('constraints', () => {
  it.each<[string, string, RegExp]>([
    // audits
    ['non-HTTP URL', insertAudit('file:///etc/passwd'), check('audits_url_check')],
    ['URL with credentials', insertAudit('https://user:pass@x.example'), check('audits_url_no_userinfo_check')],
    ['URL with a user name', insertAudit('HTTP://user@x.example/'), check('audits_url_no_userinfo_check')],
    ['credentials after extra slashes', insertAudit('https:///user:pass@x.example'), check('audits_url_no_userinfo_check')],
    ['URL with a tab', insertAudit('https://\t/user@x.example'), check('audits_url_no_whitespace_check')],
    ['out-of-range score', updateAudit('score_seo = 101'), check('audits_score_seo_check')],
    ['empty scoring version', updateAudit(`scoring_version = ''`), check('audits_scoring_version_check')],
    ['long scoring version', updateAudit(`scoring_version = repeat('v', 51)`), check('audits_scoring_version_check')],
    ['malformed error code', updateAudit(`status = 'failed', finished_at = now(), error_code = 'Bad code!'`), check('audits_error_code_format_check')],
    ['error code without failure', updateAudit(`error_code = 'timeout'`), check('audits_error_code_only_when_failed_check')],
    ['completed without finished_at', updateAudit(`status = 'completed'`), check('audits_finished_at_matches_status_check')],
    ['failed without finished_at', updateAudit(`status = 'failed'`), check('audits_finished_at_matches_status_check')],
    ['finished_at while running', updateAudit(`status = 'running', finished_at = now()`), check('audits_finished_at_matches_status_check')],
    // audit_pages
    ['non-HTTP page URL', updatePage(`url = 'javascript:alert(1)'`), check('audit_pages_url_http_check')],
    ['page URL with a newline', updatePage(`url = E'https://x.example/\\n'`), check('audit_pages_url_no_whitespace_check')],
    ['page URL with credentials', updatePage(`url = 'https://u:p@x.example'`), check('audit_pages_url_no_userinfo_check')],
    ['long page title', updatePage(`title = repeat('t', 1001)`), check('audit_pages_title_length_check')],
    // audit_issues
    ['empty description', updateIssue(`description = ''`), check('audit_issues_description_length_check')],
    ['long description', updateIssue(`description = repeat('d', 5001)`), check('audit_issues_description_length_check')],
    ['empty recommendation', updateIssue(`recommendation = ''`), check('audit_issues_recommendation_length_check')],
    ['long recommendation', updateIssue(`recommendation = repeat('r', 5001)`), check('audit_issues_recommendation_length_check')],
    ['evidence array', updateIssue(`evidence = '[]'`), check('audit_issues_evidence_check')],
    ['oversized evidence', updateIssue(`evidence = jsonb_build_object('a', repeat('x', 16384))`), check('audit_issues_evidence_check')],
    ['duplicate fingerprint', `insert into public.audit_issues
       (audit_id, category, severity, source, confidence, title, description, evidence, recommendation, fingerprint)
       values ('${alice.audit}', 'seo', 'low', 'verified', 'low', 't', 'd', '{}', 'r', 'alice-1')`, /duplicate key/],
    ['issue on a page of another audit', updateIssue(`page_id = '${bob.page}'`), /foreign key constraint "audit_issues_page_id_audit_id_fkey"/],
    // audit_jobs
    ['long job error', updateJob(`last_error = repeat('e', 2001)`), check('audit_jobs_last_error_length_check')],
    ['long lock owner', updateJob(`locked_by = repeat('w', 201)`), check('audit_jobs_locked_by_length_check')],
    ['too many attempts', updateJob('attempts = 4'), check('audit_jobs_attempts_within_max_check')],
    ['running job without a lock', updateJob(`status = 'running'`), check('audit_jobs_lock_matches_status_check')],
    ['lock on a queued job', updateJob('locked_at = now()'), check('audit_jobs_lock_matches_status_check')],
    // generated_fixes
    ['unknown language', updateFix(`language = 'php'`), check('generated_fixes_language_check')],
    ['long original code', updateFix(`original_code = repeat('c', 20001)`), check('generated_fixes_original_code_check')],
    ['empty fixed code', updateFix(`fixed_code = ''`), check('generated_fixes_fixed_code_check')],
    ['long fixed code', updateFix(`fixed_code = repeat('c', 20001)`), check('generated_fixes_fixed_code_check')],
    ['empty explanation', updateFix(`explanation = ''`), check('generated_fixes_explanation_check')],
    ['long explanation', updateFix(`explanation = repeat('e', 5001)`), check('generated_fixes_explanation_check')],
    ['empty model', updateFix(`model = ''`), check('generated_fixes_model_check')],
    ['long model', updateFix(`model = repeat('m', 101)`), check('generated_fixes_model_check')],
    ['empty prompt version', updateFix(`prompt_version = ''`), check('generated_fixes_prompt_version_check')],
    ['long prompt version', updateFix(`prompt_version = repeat('v', 51)`), check('generated_fixes_prompt_version_check')],
    ['missing fixed code', updateFix('fixed_code = null'), /not-null constraint/],
    ['missing issue', updateFix('issue_id = null'), /not-null constraint/],
    ['fix for an issue of another audit', updateFix(`issue_id = '${bob.issue}'`), /foreign key constraint "generated_fixes_issue_id_audit_id_fkey"/],
    // audit_usage
    ['unknown usage kind', insertUsage({ kind: `'other'` }), /invalid input value for enum/],
    ['long operation', insertUsage({ operation: `repeat('o', 51)` }), check('audit_usage_operation_check')],
    ['long usage model', insertUsage({ model: `repeat('m', 101)` }), check('audit_usage_model_check')],
    ['negative input tokens', insertUsage({ input_tokens: '-1' }), check('audit_usage_input_tokens_check')],
    ['negative output tokens', insertUsage({ output_tokens: '-1' }), check('audit_usage_output_tokens_check')],
    ['negative cache writes', insertUsage({ cache_creation_input_tokens: '-1' }), check('audit_usage_cache_creation_input_tokens_check')],
    ['negative cache reads', insertUsage({ cache_read_input_tokens: '-1' }), check('audit_usage_cache_read_input_tokens_check')],
    ['negative cost', insertUsage({ estimated_cost_usd: '-0.1' }), check('audit_usage_estimated_cost_usd_check')],
    ['NaN cost', insertUsage({ estimated_cost_usd: `'NaN'` }), check('audit_usage_estimated_cost_usd_check')],
    ['AI request without a model', insertUsage({ model: 'null' }), check('audit_usage_kind_fields_check')],
    ['AI request without an operation', insertUsage({ operation: 'null' }), check('audit_usage_kind_fields_check')],
    ['audit creation with a model', createdUsage({ model: `'m'` }), check('audit_usage_kind_fields_check')],
    ['audit creation with an operation', createdUsage({ operation: `'o'` }), check('audit_usage_kind_fields_check')],
    ['audit creation with input tokens', createdUsage({ input_tokens: '1' }), check('audit_usage_kind_fields_check')],
    ['audit creation with output tokens', createdUsage({ output_tokens: '1' }), check('audit_usage_kind_fields_check')],
    ['audit creation with cache writes', createdUsage({ cache_creation_input_tokens: '1' }), check('audit_usage_kind_fields_check')],
    ['audit creation with cache reads', createdUsage({ cache_read_input_tokens: '1' }), check('audit_usage_kind_fields_check')],
    ['audit creation with a cost', createdUsage({ estimated_cost_usd: '1' }), check('audit_usage_kind_fields_check')],
    ['usage for an audit of another user', insertUsage({ audit_id: `'${bob.audit}'` }), /foreign key constraint "audit_usage_audit_id_user_id_fkey"/],
    ['second creation record for an audit', createdUsage({ audit_id: `'${alice.audit}'` }), /audit_usage_audit_created_key/],
  ])('rejects %s', async (_name, sql, error) => {
    await expectError(db, sql, error)
  })

  const paths: [string, string][] = [
    ['of another audit', `${bob.audit}/desktop.png`],
    ['without an audit prefix', 'desktop.png'],
    ['with a parent segment', `${alice.audit}/../${bob.audit}/desktop.png`],
    ['with an encoded parent segment', `${alice.audit}/%2e%2e/${bob.audit}/desktop.png`],
    ['with a backslash', `${alice.audit}/a\\b.png`],
    ['that is too long', `${alice.audit}/${'a'.repeat(500)}`],
  ]

  describe.each(['desktop', 'mobile'])('%s screenshot path', (device) => {
    it.each(paths)('rejects a path %s', async (_name, path) => {
      await expectError(
        db,
        updatePage(`${device}_screenshot_path = '${path}'`),
        check(`audit_pages_${device}_screenshot_path_check`),
      )
    })

    it('accepts a path inside the audit folder', async () => {
      await db.exec(updatePage(`${device}_screenshot_path = '${alice.audit}/pages/home-1.webp'`))
    })
  })

  it('accepts an @ outside the URL authority', async () => {
    await db.exec(insertAudit('https://x.example/@user?mail=a@b.example'))
  })

  it('accepts a failed audit with an error code', async () => {
    await db.exec(updateAudit(`status = 'failed', finished_at = now(), error_code = 'crawl_timeout_1'`))
  })
})

describe('cascades', () => {
  it('removes audit data but keeps usage when a user deletes an audit', async () => {
    await asRole(db, 'authenticated', ALICE, () =>
      db.exec(`delete from public.audits where id = '${alice.audit}'`))

    for (const table of ['audits', 'audit_pages', 'audit_issues', 'generated_fixes', 'audit_jobs']) {
      expect(await count(db, table), table).toBe(1)
    }
    expect(await count(db, 'audit_usage', `user_id = '${ALICE}' and audit_id is null`)).toBe(2)
    expect(await count(db, 'audit_usage', `user_id = '${BOB}' and audit_id = '${bob.audit}'`)).toBe(2)
  })

  it('removes issues and fixes with their page', async () => {
    await db.exec(`delete from public.audit_pages where id = '${alice.page}'`)

    expect(await count(db, 'audit_issues', `audit_id = '${alice.audit}'`)).toBe(0)
    expect(await count(db, 'generated_fixes', `audit_id = '${alice.audit}'`)).toBe(0)
  })

  it('removes fixes with their issue', async () => {
    await db.exec(`delete from public.audit_issues where id = '${alice.issue}'`)

    expect(await count(db, 'generated_fixes', `audit_id = '${alice.audit}'`)).toBe(0)
  })

  it('removes all data of a deleted user, including usage, and keeps others', async () => {
    expect(await count(db, 'audit_usage', `user_id = '${ALICE}'`)).toBe(2)

    await db.query('delete from auth.users where id = $1', [ALICE])

    for (const table of ['profiles', 'audits', 'audit_pages', 'audit_issues', 'generated_fixes', 'audit_jobs']) {
      expect(await count(db, table), table).toBe(1)
    }
    expect(await count(db, 'audit_usage', `user_id = '${ALICE}'`)).toBe(0)
    expect(await count(db, 'audit_usage', `user_id = '${BOB}'`)).toBe(2)
  })
})
