<script setup lang="ts">
import type { AuditListItem, AuditStatus } from '#shared/schemas/audit'

defineProps<{ audits: AuditListItem[] }>()

const statusLabel: Record<AuditStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
}
const statusClass: Record<AuditStatus, string> = {
  queued: 'bg-slate-100 text-slate-800',
  running: 'bg-blue-100 text-blue-900',
  completed: 'bg-green-100 text-green-900',
  failed: 'bg-red-100 text-red-900',
}

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (iso: string) => dateFormat.format(new Date(iso))
</script>

<template>
  <ul class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
    <li v-for="audit in audits" :key="audit.id" class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <div class="min-w-0">
        <p class="truncate font-medium text-navy-900">{{ audit.url }}</p>
        <p class="text-sm text-slate-600">
          <time :datetime="audit.created_at">{{ formatDate(audit.created_at) }}</time>
        </p>
      </div>
      <div class="flex items-center gap-3 text-sm">
        <span v-if="audit.score_overall !== null" class="font-semibold text-navy-900">
          <span class="sr-only">Score:</span>{{ audit.score_overall }}/100
        </span>
        <span class="rounded-full px-2.5 py-0.5 font-medium" :class="statusClass[audit.status]">
          {{ statusLabel[audit.status] }}
        </span>
      </div>
    </li>
  </ul>
</template>
