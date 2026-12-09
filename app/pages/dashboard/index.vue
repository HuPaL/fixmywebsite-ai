<script setup lang="ts">
useSeoMeta({ title: 'Dashboard - FixMyWebsite AI', robots: 'noindex' })

const displayName = useDisplayName()
</script>

<template>
  <div>
    <h1 class="text-2xl font-semibold text-navy-900">Dashboard</h1>
    <p class="mt-1 text-slate-700">Signed in as {{ displayName }}</p>

    <section class="mt-8 rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
      <h2 class="text-lg font-semibold text-navy-900">No audits yet</h2>
      <p class="mt-1 text-slate-700">Creating audits will be available in the next step.</p>
    </section>
  </div>
</template>
