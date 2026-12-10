<script setup lang="ts">
const props = defineProps<{
  label: string
  type?: 'text' | 'email' | 'password' | 'url'
  autocomplete?: string
  error?: string
  hint?: string
  required?: boolean
}>()

const model = defineModel<string>({ default: '' })
const id = useId()

const describedBy = computed(() => {
  const ids = [props.hint ? `${id}-hint` : null, props.error ? `${id}-error` : null]
  return ids.filter(Boolean).join(' ') || undefined
})
</script>

<template>
  <div>
    <label :for="id" class="block text-sm font-medium text-slate-700">
      {{ label }}<span v-if="required" aria-hidden="true" class="text-red-700"> *</span>
    </label>
    <!-- aria-required instead of the required attribute: the forms use Zod messages, not native validation. -->
    <input
      :id="id"
      v-model="model"
      :type="type ?? 'text'"
      :autocomplete="autocomplete"
      :aria-required="required ? 'true' : undefined"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      class="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-slate-900 shadow-sm focus:outline-2 focus:outline-offset-1 focus:outline-green-600"
      :class="error ? 'border-red-600' : 'border-slate-300'"
    >
    <p v-if="hint" :id="`${id}-hint`" class="mt-1 text-sm text-slate-600">{{ hint }}</p>
    <p v-if="error" :id="`${id}-error`" class="mt-1 text-sm text-red-700">{{ error }}</p>
  </div>
</template>
