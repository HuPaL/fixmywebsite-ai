<script setup lang="ts">
import type { AuditDetail } from '#shared/schemas/audit'

definePageMeta({ layout: 'dashboard' })

const route = useRoute()
const id = computed(() => String(route.params.id))

const { data, status, error, refresh } = await useFetch<{ data: AuditDetail }>(() => `/api/audits/${id.value}`, {
  key: () => `audit-${id.value}`,
})

const audit = computed(() => data.value?.data ?? null)
const notFound = computed(() => {
  const code = (error.value as { statusCode?: number } | null)?.statusCode
  return code === 404 || code === 400
})

useSeoMeta({ title: () => `${audit.value ? new URL(audit.value.url).host : 'Audit'} - FixMyWebsite AI`, robots: 'noindex' })

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (iso: string) => dateFormat.format(new Date(iso))

const dates = computed(() => {
  if (!audit.value) return []
  const a = audit.value
  return [
    { label: 'Created', value: a.created_at },
    { label: 'Started', value: a.started_at },
    { label: 'Finished', value: a.finished_at },
  ].filter((d): d is { label: string, value: string } => d.value !== null)
})
</script>

<template>
  <div>
    <NuxtLink to="/dashboard" class="text-sm text-slate-700 underline hover:text-navy-900">&larr; Back to dashboard</NuxtLink>

    <p v-if="status === 'pending' && !audit" role="status" class="mt-6 text-slate-700">Loading audit...</p>

    <div v-else-if="notFound" class="mt-6 rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
      <h1 class="text-lg font-semibold text-navy-900">Audit not found</h1>
      <p class="mt-1 text-slate-700">It may not exist, or it belongs to another account.</p>
    </div>

    <div v-else-if="error" class="mt-6 space-y-3">
      <UiAlert>We could not load this audit.</UiAlert>
      <UiButton variant="secondary" @click="refresh()">Try again</UiButton>
    </div>

    <template v-else-if="audit">
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <h1 class="min-w-0 break-all text-2xl font-semibold text-navy-900">{{ audit.url }}</h1>
        <AuditStatusBadge :status="audit.status" />
      </div>

      <dl class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-700">
        <div v-for="date in dates" :key="date.label" class="flex gap-1">
          <dt>{{ date.label }}:</dt>
          <dd><time :datetime="date.value">{{ formatDate(date.value) }}</time></dd>
        </div>
      </dl>

      <section aria-labelledby="scores-heading" class="mt-8">
        <h2 id="scores-heading" class="mb-3 text-lg font-semibold text-navy-900">Scores</h2>
        <UiAlert v-if="audit.status === 'failed'">
          This audit failed<template v-if="audit.error_code"> (code: {{ audit.error_code }})</template>. Start a new audit to try again.
        </UiAlert>
        <p v-else-if="audit.status !== 'completed'" class="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-slate-700">
          Results are not generated yet. Audits stay queued until the analysis worker is available.
        </p>
        <AuditScores v-else :audit="audit" />
      </section>
    </template>
  </div>
</template>
