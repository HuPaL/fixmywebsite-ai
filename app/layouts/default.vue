<script setup lang="ts">
const user = useSupabaseUser()
const displayName = useDisplayName()
const { signOut } = useAuthActions()
const signingOut = ref(false)

async function onSignOut() {
  signingOut.value = true
  try {
    await signOut()
  }
  finally {
    signingOut.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="bg-navy-950 text-white">
      <div class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <NuxtLink to="/" class="font-semibold focus:outline-2 focus:outline-offset-2 focus:outline-green-400">
          FixMyWebsite <span class="text-green-400">AI</span>
        </NuxtLink>

        <nav aria-label="Account" class="flex items-center gap-3 text-sm">
          <template v-if="user">
            <NuxtLink to="/dashboard" class="hover:underline">Dashboard</NuxtLink>
            <span class="hidden text-slate-300 sm:inline">{{ displayName }}</span>
            <UiButton variant="secondary" :loading="signingOut" @click="onSignOut">Sign out</UiButton>
          </template>
          <template v-else>
            <NuxtLink to="/login" class="hover:underline">Sign in</NuxtLink>
            <NuxtLink
              to="/register"
              class="rounded-md bg-green-500 px-3 py-1.5 font-semibold text-navy-950 hover:bg-green-400 transition-colors duration-150 motion-reduce:transition-none"
            >
              Get started
            </NuxtLink>
          </template>
        </nav>
      </div>
    </header>

    <main id="main" class="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <slot />
    </main>
  </div>
</template>
