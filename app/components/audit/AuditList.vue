<script setup lang="ts">
import type { AuditListItem } from '#shared/schemas/audit'

defineProps<{ audits: AuditListItem[] }>()

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (iso: string) => dateFormat.format(new Date(iso))

function splitUrl(raw: string) {
  try {
    const url = new URL(raw)
    const path = `${url.pathname === '/' ? '' : url.pathname}${url.search}`
    return { host: url.host, path }
  }
  catch {
    return { host: raw, path: '' }
  }
}
</script>

<template>
  <ul class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
    <li v-for="audit in audits" :key="audit.id" class="relative flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <div class="min-w-0">
        <p class="truncate font-medium text-navy-900" :title="audit.url">
          <NuxtLink
            :to="`/dashboard/audits/${audit.id}`"
            class="after:absolute after:inset-0 hover:underline focus:outline-2 focus:outline-offset-[-2px] focus:outline-green-600"
          >
            {{ splitUrl(audit.url).host }}
          </NuxtLink>
        </p>
        <p class="truncate text-sm text-slate-600">
          <span v-if="splitUrl(audit.url).path">{{ splitUrl(audit.url).path }} &middot; </span>
          <time :datetime="audit.created_at">{{ formatDate(audit.created_at) }}</time>
        </p>
      </div>
      <div class="flex items-center gap-3 text-sm">
        <span v-if="audit.score_overall !== null" class="font-semibold text-navy-900">
          <span class="sr-only">Score:</span>{{ audit.score_overall }}/100
        </span>
        <AuditStatusBadge :status="audit.status" />
      </div>
    </li>
  </ul>
</template>
