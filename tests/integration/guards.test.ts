import type { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ALICE, BOB, asRole, count, createDatabase, expectError, ids, rows } from './helpers'

const { alice } = ids

const TOKEN = 't'.repeat(32)
const CHOSEN_ID = '00000000-0000-0000-0000-0000000000d1'
const SERVER_ONLY = /share_token can only be set by the server/
const ACTIVE_LIMIT = /audit_limit_active/
const DAILY_LIMIT = /audit_limit_daily/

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

const insertAudits = (total: number, userId = ALICE) =>
  `insert into public.audits (user_id, url)
   select '${userId}', 'https://n' || n || '.example' from generate_series(1, ${total}) as n`

const finishAllJobs = () => db.exec(`update public.audit_jobs set status = 'done'`)

describe('audit id', () => {
  it('replaces an id chosen by a user', async () => {
    const [created] = await asAlice(() => rows<{ id: string }>(
      db,
      `insert into public.audits (id, user_id, url)
       values ('${CHOSEN_ID}', '${ALICE}', 'https://n.example') returning id`,
    ))

    expect(created!.id).not.toBe(CHOSEN_ID)
    expect(await count(db, 'audits', `id = '${CHOSEN_ID}'`)).toBe(0)
  })

  it('cannot be changed by a user', async () => {
    // Without dependent rows, so that no foreign key hides a missing guard.
    const [created] = await asAlice(() => rows<{ id: string }>(
      db,
      `insert into public.audits (user_id, url) values ('${ALICE}', 'https://n.example') returning id`,
    ))
    await db.exec(`delete from public.audit_jobs where audit_id = '${created!.id}'`)
    await db.exec(`delete from public.audit_usage where audit_id = '${created!.id}'`)

    await asAlice(() => expectError(
      db,
      `update public.audits set id = '${CHOSEN_ID}' where id = '${created!.id}'`,
      /audit id cannot be changed/,
    ))
  })

  it('can still be chosen by the service role', async () => {
    await asRole(db, 'service_role', '', () => db.exec(
      `insert into public.audits (id, user_id, url)
       values ('${CHOSEN_ID}', '${ALICE}', 'https://n.example')`,
    ))

    expect(await count(db, 'audits', `id = '${CHOSEN_ID}'`)).toBe(1)
  })
})

describe('share token', () => {
  const share = `update public.audits set share_token = '${TOKEN}' where id = '${alice.audit}'`

  it('cannot be set by a user', async () => {
    await asAlice(async () => {
      await expectError(db, share, SERVER_ONLY)
      await expectError(
        db,
        `insert into public.audits (user_id, url, share_token)
         values ('${ALICE}', 'https://n.example', '${TOKEN}')`,
        SERVER_ONLY,
      )
    })
  })

  it('can be set by the service role and only cleared by the owner', async () => {
    await asRole(db, 'service_role', '', () => db.exec(share))

    await asAlice(async () => {
      await db.exec(`update public.audits set url = 'https://c.example' where id = '${alice.audit}'`)
      await expectError(
        db,
        `update public.audits set share_token = '${'u'.repeat(32)}' where id = '${alice.audit}'`,
        SERVER_ONLY,
      )
      await db.exec(`update public.audits set share_token = null where id = '${alice.audit}'`)
    })

    expect(await count(db, 'audits', 'share_token is not null')).toBe(0)
  })
})

describe('audit limits', () => {
  // Each user already has one seeded audit with a queued job and a creation record
  // dated far in the past.
  it('allows three queued or running audits and rejects the fourth', async () => {
    await asAlice(async () => {
      await db.exec(insertAudits(2))
      await expectError(db, insertAudits(1), ACTIVE_LIMIT)
    })
  })

  it('rejects a multi-row insert that exceeds the limit', async () => {
    await asAlice(() => expectError(db, insertAudits(10), ACTIVE_LIMIT))
    expect(await count(db, 'audits', `user_id = '${ALICE}'`)).toBe(1)
  })

  it('cannot be bypassed by marking own audits as completed', async () => {
    await asAlice(async () => {
      await db.exec(insertAudits(2))
      await db.exec(`update public.audits set status = 'completed', finished_at = now()`)
      await expectError(db, insertAudits(1), ACTIVE_LIMIT)
    })
  })

  it('counts every user separately', async () => {
    await asAlice(() => db.exec(insertAudits(2)))
    await asRole(db, 'authenticated', BOB, () => db.exec(insertAudits(2, BOB)))
  })

  it('allows twenty audits a day, even if they are deleted afterwards', async () => {
    for (let created = 0; created < 20; created++) {
      await asAlice(() => db.exec(insertAudits(1)))
      await asAlice(() => db.exec(`delete from public.audits`))
    }

    await asAlice(() => expectError(db, insertAudits(1), DAILY_LIMIT))
  })

  it('ignores usage older than 24 hours', async () => {
    await db.exec(
      `insert into public.audit_usage (user_id, kind, created_at)
       select '${ALICE}', 'audit_created', now() - interval '25 hours'
       from generate_series(1, 30)`,
    )
    await finishAllJobs()

    await asAlice(() => db.exec(insertAudits(1)))
  })

  it('also applies to the service role', async () => {
    await asRole(db, 'service_role', '', () => expectError(db, insertAudits(3), ACTIVE_LIMIT))
  })
})
