import type { LoginInput, RegisterInput } from '#shared/schemas/auth'

export interface SignUpResult {
  error: string | null
  /** True when the user must confirm their email before signing in. */
  needsConfirmation: boolean
}

export function useAuthActions() {
  const supabase = useSupabaseClient()

  async function signIn(input: LoginInput): Promise<string | null> {
    const { error } = await supabase.auth.signInWithPassword(input)
    return error ? authErrorMessage(error, 'sign-in') : null
  }

  async function signUp(input: RegisterInput): Promise<SignUpResult> {
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        // Stored in the user metadata and copied to profiles by a database trigger.
        data: input.displayName ? { display_name: input.displayName } : undefined,
        emailRedirectTo: `${window.location.origin}/confirm`,
      },
    })

    if (error) return { error: authErrorMessage(error, 'sign-up'), needsConfirmation: false }
    // Without a session the project requires email confirmation. The response is
    // the same for an address that is already registered.
    return { error: null, needsConfirmation: !data.session }
  }

  async function signOut(): Promise<void> {
    await supabase.auth.signOut()
    await navigateTo('/login')
  }

  return { signIn, signUp, signOut }
}
