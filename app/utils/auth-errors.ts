/** The part of a Supabase auth error that the messages depend on. */
export interface AuthErrorLike {
  code?: string
  status?: number
}

const RATE_LIMITED = 'Too many attempts. Please wait a few minutes and try again.'
const GENERIC = 'Something went wrong. Please try again.'

/**
 * Maps a Supabase auth error to a message that is safe to show.
 * Unknown errors get a generic message, so internal details and account
 * existence are not revealed.
 */
export function authErrorMessage(error: AuthErrorLike, action: 'sign-in' | 'sign-up'): string {
  switch (error.code) {
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return RATE_LIMITED
    case 'invalid_credentials':
      return 'Invalid email or password.'
    case 'email_not_confirmed':
      return 'Confirm your email address first. Check your inbox for the confirmation link.'
    case 'weak_password':
      return 'This password is too weak. Use a longer or less common password.'
    case 'email_address_invalid':
      return 'Enter a valid email address.'
    case 'signup_disabled':
      return 'Registration is currently closed.'
    default:
      if (error.status === 429) return RATE_LIMITED
      return action === 'sign-up'
        ? 'We could not create your account. Check your details and try again.'
        : GENERIC
  }
}
