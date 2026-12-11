<script setup lang="ts">
import type { AuditDetail } from '#shared/schemas/audit'

const props = defineProps<{ audit: AuditDetail }>()

const scores = computed(() => [
  { label: 'Overall', value: props.audit.score_overall },
  { label: 'SEO', value: props.audit.score_seo },
  { label: 'Performance', value: props.audit.score_performance },
  { label: 'Accessibility', value: props.audit.score_accessibility },
  { label: 'UX', value: props.audit.score_ux },
])
</script>

<template>
  <dl class="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3 lg:grid-cols-5">
    <div v-for="score in scores" :key="score.label">
      <dt class="text-sm text-slate-600">{{ score.label }}</dt>
      <dd class="mt-1 text-xl font-semibold text-navy-900">
        <template v-if="score.value !== null">{{ score.value }}<span class="text-sm font-normal text-slate-600">/100</span></template>
        <template v-else><span aria-hidden="true">&ndash;</span><span class="sr-only">Not available</span></template>
      </dd>
    </div>
  </dl>
</template>
