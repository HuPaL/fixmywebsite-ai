<script setup lang="ts">
import { PASSWORD_REQUIREMENTS, registerSchema } from '#shared/schemas/auth'

definePageMeta({ layout: 'auth', middleware: 'guest' })
useSeoMeta({ title: 'Create account - FixMyWebsite AI', robots: 'noindex' })

const form = reactive({ displayName: '', email: '', password: '', confirmPassword: '' })
const { fieldErrors, validate } = useZodForm(registerSchema)
const { signUp } = useAuthActions()

const submitting = ref(false)
const formError = ref<string | null>(null)
const confirmationSentTo = ref<string | null>(null)

async function onSubmit() {
  formError.value = null
  const values = validate(form)
  if (!values) return

  submitting.value = true
  const result = await signUp(values)
  submitting.value = false

  if (result.error) {
    formError.value = result.error
    return
  }
  if (result.needsConfirmation) {
    confirmationSentTo.value = values.email
    return
  }
  await navigateTo('/dashboard')
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-navy-900">Create your account</h1>

    <div v-if="confirmationSentTo" class="mt-4 space-y-4">
      <UiAlert variant="success">
        If this address can be registered, a confirmation link is on its way to
        <strong>{{ confirmationSentTo }}</strong>. Open it to finish creating your account.
      </UiAlert>
      <NuxtLink to="/login" class="text-sm font-medium text-green-700 underline">Back to sign in</NuxtLink>
    </div>

    <template v-else>
      <form class="mt-4 space-y-4" novalidate @submit.prevent="onSubmit">
        <UiAlert v-if="formError">{{ formError }}</UiAlert>
        <p class="text-sm text-slate-600">All fields are required.</p>

        <UiInput
          v-model="form.displayName"
          label="Name"
          autocomplete="name"
          required
          :error="fieldErrors.displayName"
        />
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
          autocomplete="new-password"
          required
          :hint="PASSWORD_REQUIREMENTS"
          :error="fieldErrors.password"
        />
        <UiInput
          v-model="form.confirmPassword"
          label="Repeat password"
          type="password"
          autocomplete="new-password"
          required
          :error="fieldErrors.confirmPassword"
        />

        <UiButton type="submit" class="w-full" :loading="submitting">Create account</UiButton>
      </form>

      <p class="mt-4 text-sm text-slate-700">
        Already registered?
        <NuxtLink to="/login" class="font-medium text-green-700 underline">Sign in</NuxtLink>
      </p>
    </template>
  </div>
</template>
