import type { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ALICE, BOB, asRole, count, createDatabase, expectError, ids, rows } from './helpers'

const { alice, bob } = ids

const PERMISSION_DENIED = /permission denied/
const RLS_VIOLATION = /row-level security policy/
const FOREIGN_KEY = /foreign key constraint/

const CRUD = ['SELECT', 'INSERT', 'UPDATE', 'DELETE']

/** Expected table privileges of signed-in users. Anonymous users have none. */
const AUTHENTICATED_PRIVILEGES: Record<string, string[]> = {
  profiles: CRUD,
  audits: CRUD,
  audit_pages: CRUD,
  audit_issues: CRUD,
  generated_fixes: CRUD,
  audit_usage: ['SELECT'],
  audit_jobs: [],
}

let db: PGlite

beforeAll(async () => {
  db = await createDatabase()
}, 60_000)

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await db.exec('begin')
})

afterEach(async () => {
  await db.exec('rollback')
})

const asAlice = <T>(run: () => Promise<T>) => asRole(db, 'authenticated', ALICE, run)

async function publicRelations(): Promise<{ name: string, rls: boolean }[]> {
  return rows(
    db,
    `select relname as name, relrowsecurity as rls from pg_class
     where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'f')
     order by relname`,
  )
}

async function privileges(role: string, table: string): Promise<string[]> {
  const result = await rows<{ privilege: string }>(
    db,
    `select privilege from unnest(array[
       'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
     ] || case when current_setting('server_version_num')::int >= 170000
            then array['MAINTAIN'] else array[]::text[] end) as privilege
     where has_table_privilege($1, $2::regclass, privilege)
       or (privilege in ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')
           and has_any_column_privilege($1, $2::regclass, privilege))`,
    [role, `public.${table}`],
  )
  return result.map(row => row.privilege)
}

describe('every public relation', () => {
  it('has row level security enabled', async () => {
    const relations = await publicRelations()

    expect(relations.length).toBeGreaterThan(0)
    expect(relations.filter(relation => !relation.rls)).toEqual([])
  })

  it('matches the privilege matrix for client roles', async () => {
    const relations = await publicRelations()
    expect(relations.map(relation => relation.name)).toEqual(
      Object.keys(AUTHENTICATED_PRIVILEGES).sort(),
    )

    for (const { name } of relations) {
      expect(await privileges('anon', name), `anon on ${name}`).toEqual([])
      expect(await privileges('authenticated', name), `authenticated on ${name}`)
        .toEqual(AUTHENTICATED_PRIVILEGES[name])
    }
  })

  it('has one policy per granted operation, only for authenticated', async () => {
    const policies = await rows<{ tablename: string, cmd: string, roles: string, has_using: boolean, has_check: boolean }>(
      db,
      `select tablename, cmd, array_to_string(roles, ',') as roles,
         qual is not null as has_using, with_check is not null as has_check
       from pg_policies where schemaname = 'public'`,
    )

    for (const [table, operations] of Object.entries(AUTHENTICATED_PRIVILEGES)) {
      expect(policies.filter(p => p.tablename === table).map(p => p.cmd).sort(), table)
        .toEqual([...operations].sort())
    }
    for (const policy of policies) {
      expect(policy.roles).toBe('authenticated')
      if (policy.cmd === 'UPDATE') {
        expect(policy).toMatchObject({ has_using: true, has_check: true })
      }
    }
  })

  it.each(Object.keys(AUTHENTICATED_PRIVILEGES))('denies anonymous access to %s', async (table) => {
    await asRole(db, 'anon', '', async () => {
      await expectError(db, `select * from public.${table}`, PERMISSION_DENIED)
      await expectError(db, `insert into public.${table} default values`, PERMISSION_DENIED)
      await expectError(db, `delete from public.${table}`, PERMISSION_DENIED)
    })
  })

  it.each([
    'select * from public.audit_jobs',
    'insert into public.audit_jobs default values',
    `update public.audit_jobs set attempts = 0`,
    'delete from public.audit_jobs',
  ])('denies a signed-in user: %s', async (sql) => {
    await asAlice(() => expectError(db, sql, PERMISSION_DENIED))
  })
})

interface OwnedTable {
  table: string
  /** Column that identifies the row of one owner. */
  key: string
  alice: string
  bob: string
  change: string
  insert: (owner: typeof alice | typeof bob) => string
  move: string
}

const ownedTables: OwnedTable[] = [
  {
    table: 'profiles',
    key: 'id',
    alice: ALICE,
    bob: BOB,
    change: `display_name = 'changed'`,
    insert: owner => `insert into public.profiles (id) values ('${owner.user}')`,
    move: `id = '${BOB}'`,
  },
  {
    table: 'audits',
    key: 'id',
    alice: alice.audit,
    bob: bob.audit,
    change: `url = 'https://changed.example'`,
    insert: owner => `insert into public.audits (user_id, url) values ('${owner.user}', 'https://n.example')`,
    move: `user_id = '${BOB}'`,
  },
  {
    table: 'audit_pages',
    key: 'id',
    alice: alice.page,
    bob: bob.page,
    change: `title = 'changed'`,
    insert: owner => `insert into public.audit_pages (audit_id, url) values ('${owner.audit}', 'https://n.example')`,
    move: `audit_id = '${bob.audit}'`,
  },
  {
    table: 'audit_issues',
    key: 'id',
    alice: alice.issue,
    bob: bob.issue,
    change: `title = 'changed'`,
    insert: owner => `insert into public.audit_issues
      (audit_id, category, severity, source, confidence, title, description, evidence, recommendation, fingerprint)
      values ('${owner.audit}', 'ux', 'low', 'ai_observation', 'low', 't', 'd', '{}', 'r', 'new')`,
    move: `audit_id = '${bob.audit}', page_id = null`,
  },
  {
    table: 'generated_fixes',
    key: 'id',
    alice: alice.fix,
    bob: bob.fix,
    change: `explanation = 'changed'`,
    insert: owner => `insert into public.generated_fixes
      (audit_id, issue_id, language, fixed_code, explanation, model, prompt_version)
      values ('${owner.audit}', '${owner.issue}', 'css', 'a {}', 'e', 'm', 'v1')`,
    // A consistent pair of Bob's ids, so only RLS can stop the move.
    move: `audit_id = '${bob.audit}', issue_id = '${bob.issue}'`,
  },
]

describe.each(ownedTables)('two-user isolation: $table', (spec) => {
  const { table, key } = spec

  it('reads only own rows', async () => {
    await asAlice(async () => {
      expect(await rows(db, `select ${key} from public.${table}`)).toEqual([{ [key]: spec.alice }])
    })
  })

  it('reads nothing without a user id', async () => {
    await asRole(db, 'authenticated', '', async () => {
      expect(await count(db, table)).toBe(0)
    })
  })

  it('inserts for itself but not for another user', async () => {
    // A profile already exists for both users.
    if (table === 'profiles') await db.exec('delete from public.profiles')

    await asAlice(async () => {
      await expectError(db, spec.insert(bob), RLS_VIOLATION)
      expect((await db.query(spec.insert(alice))).affectedRows).toBe(1)
    })
  })

  it('updates own rows only', async () => {
    await asAlice(async () => {
      const update = (id: string) =>
        rows(db, `update public.${table} set ${spec.change} where ${key} = '${id}' returning ${key}`)

      expect(await update(spec.bob)).toEqual([])
      expect(await update(spec.alice)).toEqual([{ [key]: spec.alice }])
      // Without a filter, still only the own row is affected.
      expect(await rows(db, `update public.${table} set ${spec.change} returning ${key}`))
        .not.toContainEqual({ [key]: spec.bob })
    })
  })

  // A WHERE or RETURNING clause also applies the SELECT policy, which would hide
  // a permissive USING clause. These statements deliberately have neither.
  it.each([
    ['update', `update public.${table} set ${spec.change}`],
    ['delete', `delete from public.${table}`],
  ])('leaves foreign rows intact on an unfiltered %s', async (_operation, sql) => {
    const bobRow = `select * from public.${table} where ${key} = '${spec.bob}'`
    const before = await rows(db, bobRow)

    await asAlice(() => db.exec(sql))

    expect(before).toHaveLength(1)
    expect(await rows(db, bobRow)).toEqual(before)
  })

  it('cannot move a row to another user', async () => {
    await asAlice(async () => {
      await expectError(
        db,
        `update public.${table} set ${spec.move} where ${key} = '${spec.alice}'`,
        RLS_VIOLATION,
      )
      // Without a WHERE clause the SELECT policy is not applied to the new row,
      // so only the WITH CHECK of the UPDATE policy can reject the move.
      await expectError(db, `update public.${table} set ${spec.move}`, RLS_VIOLATION)
    })
  })

  it('deletes own rows only', async () => {
    await asAlice(async () => {
      expect(await rows(db, `delete from public.${table} where ${key} = '${spec.bob}' returning ${key}`))
        .toEqual([])
      expect(await rows(db, `delete from public.${table} returning ${key}`))
        .toEqual([{ [key]: spec.alice }])
    })
    expect(await count(db, table, `${key} = '${spec.bob}'`)).toBe(1)
  })
})

describe('cross-audit references', () => {
  it.each<[string, string, RegExp]>([
    ['attach an own issue to a foreign page',
      `update public.audit_issues set page_id = '${bob.page}' where id = '${alice.issue}'`, FOREIGN_KEY],
    ['attach an own fix to a foreign issue',
      `update public.generated_fixes set issue_id = '${bob.issue}' where id = '${alice.fix}'`, FOREIGN_KEY],
    ['create a fix in an own audit for a foreign issue',
      `insert into public.generated_fixes
         (audit_id, issue_id, language, fixed_code, explanation, model, prompt_version)
       values ('${alice.audit}', '${bob.issue}', 'css', 'a {}', 'e', 'm', 'v1')`, FOREIGN_KEY],
    ['create a fix in a foreign audit for an own issue',
      `insert into public.generated_fixes
         (audit_id, issue_id, language, fixed_code, explanation, model, prompt_version)
       values ('${bob.audit}', '${alice.issue}', 'css', 'a {}', 'e', 'm', 'v1')`, RLS_VIOLATION],
    ['point an own page at a foreign screenshot',
      `update public.audit_pages set desktop_screenshot_path = '${bob.audit}/desktop.png'
       where id = '${alice.page}'`, /audit_pages_desktop_screenshot_path_check/],
  ])('cannot %s', async (_name, sql, error) => {
    await asAlice(() => expectError(db, sql, error))
  })
})

describe('usage ledger', () => {
  it('shows a user only their own usage', async () => {
    await asAlice(async () => {
      expect(await count(db, 'audit_usage')).toBe(2)
      expect(await count(db, 'audit_usage', `user_id <> '${ALICE}'`)).toBe(0)
    })
  })

  it('shows nothing without a user id', async () => {
    await asRole(db, 'authenticated', '', async () => {
      expect(await count(db, 'audit_usage')).toBe(0)
    })
  })

  it.each([
    `insert into public.audit_usage (user_id, kind) values ('${ALICE}', 'audit_created')`,
    `update public.audit_usage set succeeded = false`,
    'delete from public.audit_usage',
    'truncate public.audit_usage',
  ])('denies a signed-in user: %s', async (sql) => {
    await asAlice(() => expectError(db, sql, PERMISSION_DENIED))
  })

  it.each([
    `update public.audit_usage set succeeded = false`,
    'delete from public.audit_usage',
    'truncate public.audit_usage',
  ])('is append-only for the service role: %s', async (sql) => {
    await asRole(db, 'service_role', '', () => expectError(db, sql, PERMISSION_DENIED))
  })

  it('accepts inserts and still detaches deleted audits for the service role', async () => {
    await asRole(db, 'service_role', '', async () => {
      await db.exec(
        `insert into public.audit_usage (user_id, kind, operation, model)
         values ('${ALICE}', 'ai_request', 'ux_analysis', 'm')`,
      )
      await db.exec(`delete from public.audits where id = '${alice.audit}'`)
      expect(await count(db, 'audit_usage', `user_id = '${ALICE}' and audit_id is null`)).toBe(3)
    })
  })
})

describe('function privileges', () => {
  it('lets no client role execute any public function', async () => {
    const result = await rows<{ name: string, anon: boolean, authenticated: boolean }>(
      db,
      `select proname as name,
         has_function_privilege('anon', oid, 'EXECUTE') as anon,
         has_function_privilege('authenticated', oid, 'EXECUTE') as authenticated
       from pg_proc where pronamespace = 'public'::regnamespace order by proname`,
    )

    expect(result.map(row => row.name)).toEqual(
      [
        'enforce_audit_limits',
        'enqueue_audit_job',
        'guard_audit_columns',
        'handle_new_user',
        'record_audit_usage',
        'set_updated_at',
      ],
    )
    expect(result.filter(row => row.anon || row.authenticated)).toEqual([])
  })
})

describe('default privileges', () => {
  it('does not expose a newly created table to client roles', async () => {
    await db.exec('create table public.future_table (id int)')

    expect(await privileges('anon', 'future_table')).toEqual([])
    expect(await privileges('authenticated', 'future_table')).toEqual([])
    expect(await privileges('service_role', 'future_table')).toContain('SELECT')
  })

  it.each(['public', 'auth'])('does not expose a new function in schema %s', async (schema) => {
    await db.exec(`create function ${schema}.future_function() returns int language sql as 'select 1'`)

    const [result] = await rows(
      db,
      `select has_function_privilege('anon', $1, 'EXECUTE') as anon,
         has_function_privilege('authenticated', $1, 'EXECUTE') as authenticated`,
      [`${schema}.future_function()`],
    )
    expect(result).toEqual({ anon: false, authenticated: false })
  })
})
