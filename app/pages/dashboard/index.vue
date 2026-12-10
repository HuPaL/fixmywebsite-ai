<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
useSeoMeta({ title: 'Dashboard - FixMyWebsite AI', robots: 'noindex' })

const displayName = useDisplayName()
const { audits, status, error, refresh, createAudit } = useAudits()
const { usage, status: usageStatus, error: usageError, refresh: refreshUsage } = useUsage()

const formSection = ref<HTMLElement | null>(null)

function focusUrlInput() {
  formSection.value?.querySelector<HTMLInputElement>('input')?.focus()
}

// A new audit changes the usage counters.
async function submitAudit(url: string) {
  const result = await createAudit(url)
  if (!result.error) await refreshUsage()
  return result
}
</script>

<template>
  <div>
    <h1 class="text-2xl font-semibold text-navy-900">Dashboard</h1>
    <p class="mt-1 text-slate-700">Signed in as {{ displayName }}</p>

    <section aria-labelledby="usage-heading" class="mt-8">
      <h2 id="usage-heading" class="mb-3 text-lg font-semibold text-navy-900">Usage this month</h2>
      <p v-if="usageStatus === 'pending' && !usage" role="status" class="text-slate-700">Loading usage...</p>
      <div v-else-if="usageError" class="space-y-3">
        <UiAlert>We could not load your usage.</UiAlert>
        <UiButton variant="secondary" @click="refreshUsage()">Try again</UiButton>
      </div>
      <DashboardUsageCard v-else-if="usage" :usage="usage" />
    </section>

    <section ref="formSection" aria-labelledby="new-audit" class="mt-8 rounded-lg border border-slate-200 bg-white p-4">
      <h2 id="new-audit" class="mb-3 text-lg font-semibold text-navy-900">New audit</h2>
      <AuditForm :submit="submitAudit" />
    </section>

    <section aria-labelledby="audits-heading" class="mt-8">
      <h2 id="audits-heading" class="mb-3 text-lg font-semibold text-navy-900">Audit history</h2>

      <p v-if="status === 'pending'" role="status" class="text-slate-700">Loading audits...</p>

      <div v-else-if="error" class="space-y-3">
        <UiAlert>We could not load your audits.</UiAlert>
        <UiButton variant="secondary" @click="refresh()">Try again</UiButton>
      </div>

      <DashboardEmptyState v-else-if="!audits.length" @start="focusUrlInput" />

      <template v-else>
        <AuditList :audits="audits" />
        <p class="mt-3 text-sm text-slate-600">
          Audits stay queued until the analysis worker is available. Results are not generated yet.
        </p>
      </template>
    </section>
  </div>
</template>
