import { z } from 'zod'

// bcrypt, used by Supabase Auth, ignores everything after 72 bytes.
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 72
export const DISPLAY_NAME_MAX_LENGTH = 100

/** Shown next to the password field, keep in sync with newPasswordSchema. */
export const PASSWORD_REQUIREMENTS
  = `At least ${PASSWORD_MIN_LENGTH} characters, with a lowercase letter, an uppercase letter and a digit.`

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Enter your email address')
  .pipe(z.email('Enter a valid email address').max(254, 'Email address is too long'))

// Unicode classes, so that letters of any alphabet count.
const newPasswordSchema = z
  .string()
  .min(1, 'Enter a password')
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer`)
  .regex(/\p{Ll}/u, 'Password must contain a lowercase letter')
  .regex(/\p{Lu}/u, 'Password must contain an uppercase letter')
  .regex(/\p{Nd}/u, 'Password must contain a digit')

export const loginSchema = z.object({
  email: emailSchema,
  // No strength rules at sign-in: they only matter when a password is chosen.
  password: z.string().min(1, 'Enter your password').max(PASSWORD_MAX_LENGTH, 'Password is too long'),
})

export const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, 'Enter your name')
      .max(DISPLAY_NAME_MAX_LENGTH, `Name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer`),
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Repeat your password'),
  })
  .refine(values => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export type LoginInput = z.output<typeof loginSchema>
export type RegisterInput = z.output<typeof registerSchema>
