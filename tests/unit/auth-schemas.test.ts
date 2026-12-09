import { describe, expect, it } from 'vitest'
import { authErrorMessage } from '../../app/utils/auth-errors'
import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  loginSchema,
  registerSchema,
} from '../../shared/schemas/auth'

const validRegistration = {
  displayName: 'Ann',
  email: 'user@example.com',
  password: 'Correct1horse',
  confirmPassword: 'Correct1horse',
}

/** First message per field, which is what the forms show (see useZodForm). */
function messages(result: { success: boolean, error?: { issues: { path: PropertyKey[], message: string }[] } }) {
  const first: Record<string, string> = {}
  for (const issue of result.error?.issues ?? []) {
    first[issue.path.join('.')] ??= issue.message
  }
  return first
}

const withPassword = (password: string) => ({ ...validRegistration, password, confirmPassword: password })

describe('loginSchema', () => {
  it('normalizes the email address', () => {
    const result = loginSchema.parse({ email: '  User@Example.COM ', password: 'x' })

    expect(result.email).toBe('user@example.com')
  })

  it.each([
    ['empty email', { email: '', password: 'x' }, 'email'],
    ['whitespace-only email', { email: '   ', password: 'x' }, 'email'],
    ['malformed email', { email: 'not-an-email', password: 'x' }, 'email'],
    ['empty password', { email: 'user@example.com', password: '' }, 'password'],
    ['too long password', { email: 'user@example.com', password: 'x'.repeat(PASSWORD_MAX_LENGTH + 1) }, 'password'],
  ])('rejects %s', (_name, input, field) => {
    const result = loginSchema.safeParse(input)

    expect(result.success).toBe(false)
    expect(Object.keys(messages(result))).toContain(field)
  })

  it('requires both fields', () => {
    expect(Object.keys(messages(loginSchema.safeParse({})))).toEqual(['email', 'password'])
  })

  it('does not apply strength rules at sign-in', () => {
    expect(loginSchema.safeParse({ email: 'user@example.com', password: 'a' }).success).toBe(true)
  })
})

describe('registerSchema', () => {
  it('accepts a valid registration', () => {
    expect(registerSchema.safeParse(validRegistration).success).toBe(true)
  })

  it('requires every field', () => {
    expect(Object.keys(messages(registerSchema.safeParse({}))).sort())
      .toEqual(['confirmPassword', 'displayName', 'email', 'password'])
  })

  it.each([
    ['an empty name', ''],
    ['a whitespace-only name', '   '],
  ])('rejects %s', (_name, displayName) => {
    expect(messages(registerSchema.safeParse({ ...validRegistration, displayName })))
      .toEqual({ displayName: 'Enter your name' })
  })

  it('trims the display name', () => {
    expect(registerSchema.parse({ ...validRegistration, displayName: '  Ann  ' }).displayName).toBe('Ann')
  })

  it('rejects a display name over the limit', () => {
    const result = registerSchema.safeParse({
      ...validRegistration,
      displayName: 'n'.repeat(DISPLAY_NAME_MAX_LENGTH + 1),
    })

    expect(messages(result)).toHaveProperty('displayName')
  })

  it('rejects an invalid email', () => {
    expect(messages(registerSchema.safeParse({ ...validRegistration, email: 'nope' }))).toHaveProperty('email')
  })

  it('rejects an empty password confirmation', () => {
    expect(messages(registerSchema.safeParse({ ...validRegistration, confirmPassword: '' })))
      .toEqual({ confirmPassword: 'Repeat your password' })
  })

  describe('password rules', () => {
    it.each([
      ['empty', '', 'Enter a password'],
      ['too short', 'Aa1', `Password must be at least ${PASSWORD_MIN_LENGTH} characters`],
      ['too long', `Aa1${'x'.repeat(PASSWORD_MAX_LENGTH)}`, `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer`],
      ['without a lowercase letter', 'CORRECT1HORSE', 'Password must contain a lowercase letter'],
      ['without an uppercase letter', 'correct1horse', 'Password must contain an uppercase letter'],
      ['without a digit', 'CorrectHorse', 'Password must contain a digit'],
      ['only digits', '12345678', 'Password must contain a lowercase letter'],
      ['only symbols', '!!!!!!!!!!', 'Password must contain a lowercase letter'],
    ])('rejects a password that is %s', (_name, password, message) => {
      expect(messages(registerSchema.safeParse(withPassword(password)))).toMatchObject({ password: message })
    })

    it('accepts passwords at exactly the length bounds', () => {
      for (const length of [PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH]) {
        const password = `Aa1${'x'.repeat(length - 3)}`

        expect(registerSchema.safeParse(withPassword(password)).success, `length ${length}`).toBe(true)
      }
    })

    it('accepts symbols and spaces next to the required classes', () => {
      expect(registerSchema.safeParse(withPassword('Correct horse 1!')).success).toBe(true)
    })

    it('counts letters of any alphabet', () => {
      expect(registerSchema.safeParse(withPassword('Пароль1абвг')).success).toBe(true)
      expect(registerSchema.safeParse(withPassword('пароль1абвг')).success).toBe(false)
    })

    it('does not touch the password, so spaces are kept', () => {
      expect(registerSchema.parse(withPassword('  Correct1horse  ')).password).toBe('  Correct1horse  ')
    })
  })

  describe('password confirmation', () => {
    it('reports a mismatch on the confirmation field', () => {
      const result = registerSchema.safeParse({ ...validRegistration, confirmPassword: 'Different1horse' })

      expect(messages(result)).toEqual({ confirmPassword: 'Passwords do not match' })
    })

    it('is case sensitive', () => {
      const result = registerSchema.safeParse({ ...validRegistration, confirmPassword: 'correct1HORSE' })

      expect(messages(result)).toEqual({ confirmPassword: 'Passwords do not match' })
    })

    it('does not trim before comparing', () => {
      const result = registerSchema.safeParse({ ...validRegistration, confirmPassword: 'Correct1horse ' })

      expect(messages(result)).toEqual({ confirmPassword: 'Passwords do not match' })
    })

    it('is still reported next to an invalid password', () => {
      const result = registerSchema.safeParse({ ...validRegistration, password: 'weak', confirmPassword: 'other' })

      expect(Object.keys(messages(result)).sort()).toEqual(['confirmPassword', 'password'])
    })

    it('adds no confirmation error when a weak password is repeated correctly', () => {
      expect(Object.keys(messages(registerSchema.safeParse(withPassword('weak'))))).toEqual(['password'])
    })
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
