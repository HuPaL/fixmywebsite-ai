<script setup lang="ts">
const menuOpen = ref(false)
const route = useRoute()
let opener: HTMLElement | null = null

function openMenu() {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  menuOpen.value = true
  nextTick(() => document.querySelector<HTMLElement>('#sidebar nav a')?.focus())
}

function closeMenu() {
  if (!menuOpen.value) return
  menuOpen.value = false
  opener?.focus()
  opener = null
}

function toggleMenu() {
  if (menuOpen.value) closeMenu()
  else openMenu()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') closeMenu()
}

// Close the drawer after navigating (do not steal focus back from the new page).
watch(() => route.path, () => {
  menuOpen.value = false
  opener = null
})

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="min-h-screen lg:flex" :data-drawer-open="menuOpen || undefined">
    <LayoutAppSidebar :open="menuOpen" @close="closeMenu" />

    <div class="flex min-w-0 flex-1 flex-col">
      <LayoutAppHeader :menu-open="menuOpen" @toggle-menu="toggleMenu" />
      <main id="main" class="w-full flex-1 px-4 py-8 lg:px-8">
        <slot />
      </main>
    </div>
  </div>
</template>
