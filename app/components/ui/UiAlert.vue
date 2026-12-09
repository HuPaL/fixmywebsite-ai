<script setup lang="ts">
const props = withDefaults(defineProps<{
  variant?: 'error' | 'success'
}>(), {
  variant: 'error',
})
</script>

<template>
  <div
    :role="props.variant === 'error' ? 'alert' : 'status'"
    class="rounded-md border px-3 py-2 text-sm"
    :class="props.variant === 'error'
      ? 'border-red-300 bg-red-50 text-red-800'
      : 'border-green-300 bg-green-50 text-green-900'"
  >
    <slot />
  </div>
</template>
