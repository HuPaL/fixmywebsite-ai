/**
 * Name of the signed-in user. Accounts created before the name became required
 * have none, so they fall back to the email.
 */
export function useDisplayName() {
  const user = useSupabaseUser()

  return computed(() => {
    const name = user.value?.user_metadata?.display_name
    return typeof name === 'string' && name.trim() ? name.trim() : user.value?.email
  })
}
