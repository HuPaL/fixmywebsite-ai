<script setup lang="ts">
defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const items = useDashboardNav()
</script>

<template>
  <div>
    <div
      v-if="open"
      class="fixed inset-0 z-30 bg-navy-950/60 lg:hidden"
      aria-hidden="true"
      @click="emit('close')"
    />

    <aside
      id="sidebar"
      aria-label="Sidebar"
      class="fixed inset-y-0 left-0 z-40 w-64 flex-col bg-navy-950 text-white lg:sticky lg:top-0 lg:z-auto lg:flex lg:h-screen"
      :class="open ? 'flex' : 'hidden'"
    >
      <div class="flex items-center justify-between px-4 py-3">
        <NuxtLink to="/" class="font-semibold focus:outline-2 focus:outline-offset-2 focus:outline-green-400">
          FixMyWebsite <span class="text-green-400">AI</span>
        </NuxtLink>
        <button
          type="button"
          class="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors duration-150 motion-reduce:transition-none focus:outline-2 focus:outline-offset-2 focus:outline-green-400 lg:hidden"
          @click="emit('close')"
        >
          <span class="sr-only">Close menu</span>
          <span aria-hidden="true" class="block text-xl leading-none">&times;</span>
        </button>
      </div>

      <nav aria-label="Dashboard" class="mt-2 flex-1 px-2">
        <ul class="space-y-1">
          <li v-for="item in items" :key="item.to">
            <NuxtLink
              :to="item.to"
              class="block rounded-md px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors duration-150 motion-reduce:transition-none focus:outline-2 focus:outline-offset-2 focus:outline-green-400"
              active-class="bg-white/10 text-white"
            >
              {{ item.label }}
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </aside>
  </div>
</template>
