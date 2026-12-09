<script setup lang="ts">
import { loginSchema } from '#shared/schemas/auth'

definePageMeta({ layout: 'auth', middleware: 'guest' })
useSeoMeta({ title: 'Sign in - FixMyWebsite AI', robots: 'noindex' })

const form = reactive({ email: '', password: '' })
const { fieldErrors, validate } = useZodForm(loginSchema)
const { signIn } = useAuthActions()

const submitting = ref(false)
const formError = ref<string | null>(null)

async function onSubmit() {
  formError.value = null
  const values = validate(form)
  if (!values) return

  submitting.value = true
  const error = await signIn(values)
  submitting.value = false

  if (error) {
    formError.value = error
    return
  }
  await navigateTo('/dashboard')
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-navy-900">Sign in</h1>

    <form class="mt-4 space-y-4" novalidate @submit.prevent="onSubmit">
      <UiAlert v-if="formError">{{ formError }}</UiAlert>
      <p class="text-sm text-slate-600">All fields are required.</p>

      <UiInput
        v-model="form.email"
        label="Email"
        type="email"
        autocomplete="email"
        required
        :error="fieldErrors.email"
      />
      <UiInput
        v-model="form.password"
        label="Password"
        type="password"
        autocomplete="current-password"
        required
        :error="fieldErrors.password"
      />

      <UiButton type="submit" class="w-full" :loading="submitting">Sign in</UiButton>
    </form>

    <p class="mt-4 text-sm text-slate-700">
      No account yet?
      <NuxtLink to="/register" class="font-medium text-green-700 underline">Create one</NuxtLink>
    </p>
  </div>
</template>
