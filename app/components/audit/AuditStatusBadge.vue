<script setup lang="ts">
import type { AuditStatus } from '#shared/schemas/audit'

defineProps<{ status: AuditStatus }>()

const label: Record<AuditStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
}
const badgeClass: Record<AuditStatus, string> = {
  queued: 'bg-slate-100 text-slate-800',
  running: 'bg-blue-100 text-blue-900',
  completed: 'bg-green-100 text-green-900',
  failed: 'bg-red-100 text-red-900',
}
</script>

<template>
  <span class="rounded-full px-2.5 py-0.5 text-sm font-medium" :class="badgeClass[status]">{{ label[status] }}</span>
</template>
