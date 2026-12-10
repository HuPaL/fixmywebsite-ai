<script setup lang="ts">
import { createAuditSchema } from '#shared/schemas/audit'

const props = defineProps<{ submit: (url: string) => Promise<{ error: string | null }> }>()

const form = reactive({ url: '' })
const { fieldErrors, validate } = useZodForm(createAuditSchema)
const submitting = ref(false)
const formError = ref<string | null>(null)

async function onSubmit() {
  formError.value = null
  const values = validate(form)
  if (!values) return

  submitting.value = true
  const { error } = await props.submit(values.url)
  submitting.value = false

  if (error) formError.value = error
  else form.url = ''
}
</script>

<template>
  <form novalidate class="space-y-3" @submit.prevent="onSubmit">
    <UiAlert v-if="formError">{{ formError }}</UiAlert>
    <div class="flex flex-col gap-3 sm:flex-row sm:items-start">
      <UiInput
        v-model="form.url"
        class="flex-1"
        label="Website URL"
        type="url"
        autocomplete="url"
        required
        :error="fieldErrors.url"
        hint="For example https://example.com"
      />
      <UiButton type="submit" class="sm:mt-7" :loading="submitting">Start audit</UiButton>
    </div>
  </form>
</template>
