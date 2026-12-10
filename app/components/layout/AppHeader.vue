<script setup lang="ts">
defineProps<{ menuOpen: boolean }>()
const emit = defineEmits<{ 'toggle-menu': [] }>()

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
  <header class="sticky top-0 z-20 border-b border-slate-200 bg-white">
    <div class="flex items-center gap-3 px-4 py-3">
      <button
        type="button"
        class="rounded-md border border-slate-300 px-2.5 py-1.5 text-slate-900 hover:bg-slate-100 transition-colors duration-150 motion-reduce:transition-none focus:outline-2 focus:outline-offset-2 focus:outline-green-600 lg:hidden"
        aria-controls="sidebar"
        :aria-expanded="menuOpen"
        @click="emit('toggle-menu')"
      >
        <span class="sr-only">Menu</span>
        <span aria-hidden="true" class="block leading-none">&#9776;</span>
      </button>

      <div class="ml-auto flex items-center gap-3 text-sm">
        <span class="hidden max-w-48 truncate text-slate-700 sm:inline">{{ displayName }}</span>
        <UiButton variant="secondary" :loading="signingOut" @click="onSignOut">Sign out</UiButton>
      </div>
    </div>
  </header>
</template>
