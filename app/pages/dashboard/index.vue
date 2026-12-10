<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
useSeoMeta({ title: 'Dashboard - FixMyWebsite AI', robots: 'noindex' })

const displayName = useDisplayName()
const { audits, status, error, refresh, createAudit } = useAudits()
</script>

<template>
  <div>
    <h1 class="text-2xl font-semibold text-navy-900">Dashboard</h1>
    <p class="mt-1 text-slate-700">Signed in as {{ displayName }}</p>

    <section aria-labelledby="new-audit" class="mt-8 rounded-lg border border-slate-200 bg-white p-4">
      <h2 id="new-audit" class="mb-3 text-lg font-semibold text-navy-900">New audit</h2>
      <AuditForm :submit="createAudit" />
    </section>

    <section aria-labelledby="audits-heading" class="mt-8">
      <h2 id="audits-heading" class="mb-3 text-lg font-semibold text-navy-900">Your audits</h2>

      <p v-if="status === 'pending'" role="status" class="text-slate-700">Loading audits...</p>

      <div v-else-if="error" class="space-y-3">
        <UiAlert>We could not load your audits.</UiAlert>
        <UiButton variant="secondary" @click="refresh()">Try again</UiButton>
      </div>

      <div v-else-if="!audits.length" class="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
        <h3 class="font-semibold text-navy-900">No audits yet</h3>
        <p class="mt-1 text-slate-700">Enter a website URL above to start your first audit.</p>
      </div>

      <template v-else>
        <AuditList :audits="audits" />
        <p class="mt-3 text-sm text-slate-600">
          Audits stay queued until the analysis worker is available. Results are not generated yet.
        </p>
      </template>
    </section>
  </div>
</template>
