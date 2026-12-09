<script setup lang="ts">
const props = withDefaults(defineProps<{
  type?: 'button' | 'submit'
  variant?: 'primary' | 'secondary'
  loading?: boolean
  disabled?: boolean
}>(), {
  type: 'button',
  variant: 'primary',
})
</script>

<template>
  <button
    :type="props.type"
    :disabled="props.disabled || props.loading"
    :aria-busy="props.loading || undefined"
    class="inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none focus:outline-2 focus:outline-offset-2 focus:outline-green-600 disabled:cursor-not-allowed disabled:opacity-60 transition"
    :class="props.variant === 'primary'
      ? 'bg-green-500 text-navy-950 hover:bg-green-400'
      : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'"
  >
    <slot />
  </button>
</template>
