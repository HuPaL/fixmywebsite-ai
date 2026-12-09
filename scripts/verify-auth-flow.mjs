// End-to-end check of sign-in, sign-out and protected routes in a real browser,
// against a running dev server and the DEVELOPMENT Supabase project.
//
//   npm run dev                                   (in another terminal)
//   node --env-file=.env scripts/verify-auth-flow.mjs [http://127.0.0.1:3000]
//
// It creates two temporary users through the admin API (no email is sent) and
// removes them afterwards. Registration is not submitted on purpose: with email
// confirmation enabled it would send a real email.
// Keys are read from the environment and are never printed.
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'

const EXPECTED_REF = 'vahkartsbtentginxrtl'
const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '')

const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_KEY
if (!url || !serviceKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in the environment')
  process.exit(2)
}
if (new URL(url).hostname !== `${EXPECTED_REF}.supabase.co`) {
  console.error(`SUPABASE_URL does not point to the expected development project (${EXPECTED_REF}). Aborting.`)
  process.exit(2)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

const results = []
function check(name, ok, detail = '') {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  -> ${detail}`}`)
}

const run = randomBytes(4).toString('hex')
const password = randomBytes(18).toString('base64url')
const confirmedEmail = `fmw-auth-${run}-ok@example.com`
const unconfirmedEmail = `fmw-auth-${run}-pending@example.com`
const displayName = `Test User ${run}`
const userIds = []

async function createUser(email, confirmed, displayName) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: confirmed,
    user_metadata: { display_name: displayName },
  })
  if (error) throw new Error(`Cannot create test user: ${error.message}`)
  userIds.push(data.user.id)
}

let browser
try {
  await createUser(confirmedEmail, true, displayName)
  await createUser(unconfirmedEmail, false, 'Pending User')

  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
  const problems = []
  page.on('pageerror', error => problems.push(error.message))
  // The browser logs every failed request as a console error, including the two
  // deliberate sign-in failures below. Failed requests are checked separately.
  const failedRequests = []
  page.on('response', (response) => {
    if (response.status() >= 400) failedRequests.push(`${response.status()} ${new URL(response.url()).pathname}`)
  })
  page.on('console', (message) => {
    if (!['error', 'warning'].includes(message.type())) return
    if (message.text().startsWith('Failed to load resource')) return
    problems.push(message.text())
  })

  const path = () => new URL(page.url()).pathname
  const hasSession = async () => (await page.context().cookies()).some(cookie => cookie.name.includes('auth-token'))
  const fillLogin = async (email, secret) => {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(secret)
    await page.getByRole('button', { name: 'Sign in' }).click()
  }
  const openLogin = async () => {
    await page.goto(`${base}/login`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800) // hydration
  }

  // Protected routes without a session
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' })
  check('anonymous visitor is redirected from /dashboard to /login', path() === '/login', page.url())

  // Failed sign-ins
  await openLogin()
  await fillLogin(confirmedEmail, `${password}-wrong`)
  await page.getByText('Invalid email or password.').waitFor({ timeout: 10000 }).catch(() => {})
  check('wrong password shows a generic error and stays on /login',
    (await page.getByText('Invalid email or password.').count()) === 1 && path() === '/login')
  check('no session after a failed sign-in', !(await hasSession()))

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await fillLogin(unconfirmedEmail, password)
  await page.getByText(/Confirm your email address first/).waitFor({ timeout: 10000 }).catch(() => {})
  check('an unconfirmed account is told to confirm its email',
    (await page.getByText(/Confirm your email address first/).count()) === 1,
    'only applies if the project requires email confirmation')

  // Successful sign-in
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await fillLogin(confirmedEmail, password)
  await page.waitForURL('**/dashboard', { timeout: 15000 }).catch(() => {})
  check('valid credentials lead to /dashboard', path() === '/dashboard', page.url())
  const signedInText = page.getByText(`Signed in as ${displayName}`)
  const shownImmediately = (await signedInText.count()) === 1
  await signedInText.waitFor({ timeout: 5000 }).catch(() => {})
  check('the dashboard shows the name after sign-in', (await signedInText.count()) === 1)
  console.log(`      (name present immediately after navigation: ${shownImmediately})`)
  check('a session cookie is set', await hasSession())

  await page.reload({ waitUntil: 'networkidle' })
  check('the session survives a reload (server-side rendered)',
    path() === '/dashboard' && (await page.getByText(`Signed in as ${displayName}`).count()) === 1, page.url())

  // Signed-in user on guest pages
  for (const guestPath of ['/login', '/register']) {
    await page.goto(`${base}${guestPath}`, { waitUntil: 'networkidle' })
    check(`a signed-in user is redirected away from ${guestPath}`, path() === '/dashboard', page.url())
  }

  // Sign out
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/login', { timeout: 15000 }).catch(() => {})
  check('sign out leads to /login', path() === '/login', page.url())
  check('the session cookie is gone after sign out', !(await hasSession()))
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' })
  check('/dashboard is protected again after sign out', path() === '/login', page.url())

  check('only the two deliberate sign-in failures returned HTTP errors',
    failedRequests.length === 2 && failedRequests.every(entry => entry === '400 /auth/v1/token'),
    failedRequests.join(', '))
  check('no browser console errors or warnings', problems.length === 0, problems.slice(0, 3).join(' | '))
}
catch (error) {
  check('verification run completed', false, error instanceof Error ? error.message : String(error))
}
finally {
  await browser?.close()
  for (const id of userIds) {
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) console.error(`Cleanup failed for a test user, delete it in the dashboard: ${error.message}`)
  }
  console.log(`\nCleanup: ${userIds.length} test users removed.`)
}

const failed = results.filter(ok => !ok).length
console.log(`${results.length - failed} passed, ${failed} failed.`)
process.exit(failed ? 1 : 0)
