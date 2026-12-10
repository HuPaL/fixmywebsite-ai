<script setup lang="ts">
import type { UsageSummary } from '#shared/schemas/usage'

const props = defineProps<{ usage: UsageSummary }>()

const number = new Intl.NumberFormat('en')
const money = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 })
const monthFormat = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })

const period = computed(() => monthFormat.format(new Date(props.usage.periodStart)))
const items = computed(() => [
  { label: 'Audits created', value: number.format(props.usage.auditsCreated) },
  { label: 'AI requests', value: number.format(props.usage.aiRequests) },
  { label: 'Tokens (input / output)', value: `${number.format(props.usage.inputTokens)} / ${number.format(props.usage.outputTokens)}` },
  { label: 'Estimated AI cost', value: money.format(props.usage.estimatedCostUsd) },
])
</script>

<template>
  <dl class="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
    <div v-for="item in items" :key="item.label">
      <dt class="text-sm text-slate-600">{{ item.label }}</dt>
      <dd class="mt-1 text-xl font-semibold text-navy-900">{{ item.value }}</dd>
    </div>
    <p class="text-sm text-slate-600 sm:col-span-2 lg:col-span-4">
      Usage for {{ period }} (UTC). AI cost is an estimate.
    </p>
  </dl>
</template>
