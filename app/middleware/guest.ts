// For pages that only make sense without a session, such as login and register.
export default defineNuxtRouteMiddleware(() => {
  const user = useSupabaseUser()

  if (user.value) {
    return navigateTo('/dashboard')
  }
})
