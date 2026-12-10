<script setup lang="ts">
defineEmits<{ start: [] }>()
</script>

<template>
  <div class="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
    <h3 class="text-lg font-semibold text-navy-900">No audits yet</h3>
    <p class="mx-auto mt-2 max-w-md text-slate-700">
      Run your first audit to check a website for SEO, performance and accessibility problems.
    </p>
    <UiButton class="mt-4" @click="$emit('start')">Enter a website URL</UiButton>
  </div>
</template>
