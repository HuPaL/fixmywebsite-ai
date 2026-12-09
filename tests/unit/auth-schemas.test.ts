import { describe, expect, it } from 'vitest'
import { authErrorMessage } from '../../app/utils/auth-errors'
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  loginSchema,
  registerSchema,
} from '../../shared/schemas/auth'

const validRegistration = {
  email: 'user@example.com',
  password: 'correct horse',
  confirmPassword: 'correct horse',
}

function messages(result: { success: boolean, error?: { issues: { path: PropertyKey[], message: string }[] } }) {
  return Object.fromEntries((result.error?.issues ?? []).map(issue => [issue.path.join('.'), issue.message]))
}

describe('loginSchema', () => {
  it('normalizes the email address', () => {
    const result = loginSchema.parse({ email: '  User@Example.COM ', password: 'x' })

    expect(result.email).toBe('user@example.com')
  })

  it.each([
    ['empty email', { email: '', password: 'x' }, 'email'],
    ['malformed email', { email: 'not-an-email', password: 'x' }, 'email'],
    ['empty password', { email: 'user@example.com', password: '' }, 'password'],
    ['too long password', { email: 'user@example.com', password: 'x'.repeat(PASSWORD_MAX_LENGTH + 1) }, 'password'],
  ])('rejects %s', (_name, input, field) => {
    const result = loginSchema.safeParse(input)

    expect(result.success).toBe(false)
    expect(Object.keys(messages(result))).toContain(field)
  })

  it('does not apply strength rules at sign-in', () => {
    expect(loginSchema.safeParse({ email: 'user@example.com', password: 'a' }).success).toBe(true)
  })
})

describe('registerSchema', () => {
  it('accepts a valid registration without a name', () => {
    expect(registerSchema.safeParse(validRegistration).success).toBe(true)
  })

  it('trims the display name', () => {
    expect(registerSchema.parse({ ...validRegistration, displayName: '  Ann  ' }).displayName).toBe('Ann')
  })

  it('rejects a short password', () => {
    const password = 'x'.repeat(PASSWORD_MIN_LENGTH - 1)
    const result = registerSchema.safeParse({ ...validRegistration, password, confirmPassword: password })

    expect(messages(result)).toHaveProperty('password')
  })

  it('rejects a password over the bcrypt limit', () => {
    const password = 'x'.repeat(PASSWORD_MAX_LENGTH + 1)
    const result = registerSchema.safeParse({ ...validRegistration, password, confirmPassword: password })

    expect(messages(result)).toHaveProperty('password')
  })

  it('accepts a password of exactly the allowed bounds', () => {
    for (const length of [PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH]) {
      const password = 'x'.repeat(length)

      expect(registerSchema.safeParse({ ...validRegistration, password, confirmPassword: password }).success).toBe(true)
    }
  })

  it('reports a mismatch on the confirmation field', () => {
    const result = registerSchema.safeParse({ ...validRegistration, confirmPassword: 'something else' })

    expect(messages(result)).toEqual({ confirmPassword: 'Passwords do not match' })
  })

  it('rejects a display name over 100 characters', () => {
    const result = registerSchema.safeParse({ ...validRegistration, displayName: 'n'.repeat(101) })

    expect(messages(result)).toHaveProperty('displayName')
  })

  it('rejects an invalid email', () => {
    expect(messages(registerSchema.safeParse({ ...validRegistration, email: 'nope' }))).toHaveProperty('email')
  })
})

describe('authErrorMessage', () => {
  it.each([
    ['invalid_credentials', 'sign-in', 'Invalid email or password.'],
    ['email_not_confirmed', 'sign-in', /Confirm your email/],
    ['weak_password', 'sign-up', /too weak/],
    ['over_request_rate_limit', 'sign-in', /Too many attempts/],
    ['over_email_send_rate_limit', 'sign-up', /Too many attempts/],
  ] as const)('maps %s', (code, action, expected) => {
    const message = authErrorMessage({ code }, action)

    if (typeof expected === 'string') expect(message).toBe(expected)
    else expect(message).toMatch(expected)
  })

  it('maps HTTP 429 without a code to the rate limit message', () => {
    expect(authErrorMessage({ status: 429 }, 'sign-in')).toMatch(/Too many attempts/)
  })

  it('does not reveal whether an address is already registered', () => {
    const message = authErrorMessage({ code: 'user_already_exists' }, 'sign-up')

    expect(message).not.toMatch(/already (registered|exists)/i)
  })

  it('hides unknown error details', () => {
    expect(authErrorMessage({ code: 'unexpected_failure' }, 'sign-in')).toBe('Something went wrong. Please try again.')
  })
})
