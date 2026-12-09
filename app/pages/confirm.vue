<script setup lang="ts">
// Target of the confirmation link in the signup email. The Supabase client
// exchanges the code in the URL for a session in the browser.
definePageMeta({ layout: 'auth' })
useSeoMeta({ title: 'Confirming your email - FixMyWebsite AI', robots: 'noindex' })

const user = useSupabaseUser()
const timedOut = ref(false)

watch(user, (value) => {
  if (value) navigateTo('/dashboard')
}, { immediate: true })

let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  timer = setTimeout(() => {
    timedOut.value = true
  }, 8000)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-navy-900">Confirming your email</h1>

    <div v-if="timedOut" class="mt-4 space-y-4">
      <UiAlert>
        We could not confirm your email. The link may have expired or was already used.
      </UiAlert>
      <NuxtLink to="/login" class="text-sm font-medium text-green-700 underline">Go to sign in</NuxtLink>
    </div>
    <p v-else class="mt-4 text-sm text-slate-700" role="status">Please wait a moment...</p>
  </div>
</template>
