// Checks the deployed schema of a DEVELOPMENT Supabase project through the real API.
//
//   node --env-file=.env scripts/verify-supabase.mjs
//
// It creates two temporary users (and one storage object), runs the checks and
// removes everything again. Never run it against production data.
// Keys are read from the environment and are never printed.
import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const EXPECTED_REF = 'vahkartsbtentginxrtl'

const url = process.env.SUPABASE_URL
const publicKey = process.env.SUPABASE_KEY ?? process.env.SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_KEY

const missing = [
  [url, 'SUPABASE_URL'],
  [publicKey, 'SUPABASE_KEY (or SUPABASE_ANON_KEY)'],
  [serviceKey, 'SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SERVICE_KEY)'],
].filter(([value]) => !value).map(([, name]) => name)

if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(', ')}`)
  process.exit(2)
}
if (new URL(url).hostname !== `${EXPECTED_REF}.supabase.co`) {
  console.error(`SUPABASE_URL does not point to the expected development project (${EXPECTED_REF}). Aborting.`)
  process.exit(2)
}

const options = { auth: { persistSession: false, autoRefreshToken: false } }
const newClient = key => createClient(url, key, options)

const anon = newClient(publicKey)
const admin = newClient(serviceKey)

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  -> ${detail}`}`)
}
const message = error => (error ? `${error.code ?? ''} ${error.message}`.trim() : 'no error')

const password = randomBytes(24).toString('base64url')
const run = randomBytes(4).toString('hex')
const users = []

async function createUser(label) {
  const email = `fmw-verify-${run}-${label}@example.com`
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw new Error(`Cannot create test user: ${error.message}`)
  users.push(data.user.id)
  const client = newClient(publicKey)
  const signedIn = await client.auth.signInWithPassword({ email, password })
  if (signedIn.error) throw new Error(`Cannot sign in test user: ${signedIn.error.message}`)
  return { id: data.user.id, client }
}

const probePath = `verify-${run}/probe.png`
const probe = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

try {
  console.log(`Project: ${EXPECTED_REF}\n`)

  // Anonymous access
  for (const table of ['profiles', 'audits', 'audit_pages', 'audit_issues', 'generated_fixes', 'audit_usage', 'audit_jobs']) {
    const { data, error } = await anon.from(table).select('*').limit(1)
    check(`anon cannot read ${table}`, Boolean(error) && !data?.length, message(error))
  }
  const anonymousSignIn = await anon.auth.signInAnonymously()
  check('anonymous sign-ins are disabled', Boolean(anonymousSignIn.error), 'anonymous sign-ins are enabled')

  // Users and the profile trigger
  const alice = await createUser('a')
  const bob = await createUser('b')
  const profiles = await admin.from('profiles').select('id').in('id', [alice.id, bob.id])
  check('a profile is created for every new user', profiles.data?.length === 2, message(profiles.error))

  // Audit creation, id and share_token guards, own data only
  const chosenId = randomUUID()
  const created = await alice.client.from('audits')
    .insert({ id: chosenId, user_id: alice.id, url: 'https://example.com/' }).select('id').single()
  check('a user can create an audit', Boolean(created.data), message(created.error))
  const auditId = created.data?.id
  check('the server replaces a client-chosen audit id', Boolean(auditId) && auditId !== chosenId)

  const jobs = await admin.from('audit_jobs').select('status').eq('audit_id', auditId)
  const usage = await admin.from('audit_usage').select('kind').eq('audit_id', auditId)
  check('creating an audit queues exactly one job', jobs.data?.length === 1 && jobs.data[0].status === 'queued', message(jobs.error))
  check('creating an audit records one usage row', usage.data?.length === 1 && usage.data[0].kind === 'audit_created', message(usage.error))

  const forgedOwner = await alice.client.from('audits').insert({ user_id: bob.id, url: 'https://example.com/' })
  check('a user cannot create an audit for another user', Boolean(forgedOwner.error), 'insert succeeded')

  const token = await alice.client.from('audits').update({ share_token: 't'.repeat(40) }).eq('id', auditId)
  check('a user cannot set share_token', Boolean(token.error), 'update succeeded')

  const bobRead = await bob.client.from('audits').select('id').eq('id', auditId)
  check('another user cannot read the audit', bobRead.data?.length === 0 && !bobRead.error, message(bobRead.error))
  const bobEdit = await bob.client.from('audits').update({ url: 'https://evil.example/' }).eq('id', auditId).select()
  check('another user cannot update the audit', bobEdit.data?.length === 0, 'update affected a row')
  const bobDelete = await bob.client.from('audits').delete().eq('id', auditId).select()
  check('another user cannot delete the audit', bobDelete.data?.length === 0, 'delete affected a row')
  const stillThere = await admin.from('audits').select('url').eq('id', auditId).single()
  check('the audit is unchanged after those attempts', stillThere.data?.url === 'https://example.com/')

  // Internal tables
  const ownUsage = await alice.client.from('audit_usage').select('kind')
  check('a user can read their own usage', ownUsage.data?.length === 1, message(ownUsage.error))
  const forgedUsage = await alice.client.from('audit_usage').insert({ user_id: alice.id, kind: 'audit_created' })
  check('a user cannot write audit_usage', Boolean(forgedUsage.error), 'insert succeeded')
  const jobRead = await alice.client.from('audit_jobs').select('*')
  check('a user cannot read audit_jobs', Boolean(jobRead.error), 'select succeeded')

  // Limits: 3 queued or running audits per user
  for (const index of [2, 3]) {
    const extra = await alice.client.from('audits').insert({ user_id: alice.id, url: `https://example.com/${index}` })
    check(`audit ${index} of 3 is accepted`, !extra.error, message(extra.error))
  }
  const fourth = await alice.client.from('audits').insert({ user_id: alice.id, url: 'https://example.com/4' })
  check('the fourth active audit is rejected', fourth.error?.message?.includes('audit_limit_active') === true, message(fourth.error))

  // Storage
  const bucket = await admin.storage.getBucket('screenshots')
  check('screenshots bucket exists and is private', bucket.data?.public === false, message(bucket.error))
  const upload = await admin.storage.from('screenshots').upload(probePath, probe, { contentType: 'image/png' })
  check('the service role can upload a screenshot', !upload.error, message(upload.error))
  for (const [label, client] of [['anon', anon], ['a signed-in user', alice.client]]) {
    const download = await client.storage.from('screenshots').download(probePath)
    check(`${label} cannot download a screenshot`, Boolean(download.error) && !download.data, 'download succeeded')
    const listed = await client.storage.from('screenshots').list(`verify-${run}`)
    check(`${label} cannot list screenshots`, !listed.data?.length, 'files are listed')
    const write = await client.storage.from('screenshots').upload(`verify-${run}/own.png`, probe, { contentType: 'image/png' })
    check(`${label} cannot upload a screenshot`, Boolean(write.error), 'upload succeeded')
  }
}
catch (error) {
  check('verification run completed', false, error instanceof Error ? error.message : String(error))
}
finally {
  await admin.storage.from('screenshots').remove([probePath, `verify-${run}/own.png`])
  for (const id of users) {
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) console.error(`Cleanup failed for a test user, delete it in the dashboard: ${error.message}`)
  }
  const leftover = users.length
    ? await admin.from('audits').select('id', { count: 'exact', head: true }).in('user_id', users)
    : { count: 0 }
  console.log(`\nCleanup: ${users.length} test users removed, ${leftover.count ?? '?'} audits left behind.`)
}

const failed = results.filter(result => !result.ok).length
console.log(`${results.length - failed} passed, ${failed} failed.`)
process.exit(failed ? 1 : 0)
