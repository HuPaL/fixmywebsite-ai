<script setup lang="ts">
useSeoMeta({
  title: 'FixMyWebsite AI',
  description: 'Find website problems. Get the fixes.',
})

const user = useSupabaseUser()
</script>

<template>
  <section class="py-12 text-center">
    <h1 class="text-4xl font-bold text-navy-900">Find website problems. Get the fixes.</h1>
    <p class="mx-auto mt-4 max-w-xl text-lg text-slate-700">
      Audit SEO, performance and accessibility of any website and get code fixes you can apply.
    </p>
    <div class="mt-8 flex justify-center gap-3">
      <NuxtLink
        v-if="user"
        to="/dashboard"
        class="rounded-md bg-green-500 px-5 py-2.5 font-semibold text-navy-950 hover:bg-green-400 transition-colors duration-150 motion-reduce:transition-none"
      >
        Open dashboard
      </NuxtLink>
      <NuxtLink
        v-else
        to="/register"
        class="rounded-md bg-green-500 px-5 py-2.5 font-semibold text-navy-950 hover:bg-green-400 transition-colors duration-150 motion-reduce:transition-none"
      >
        Create an account
      </NuxtLink>
    </div>
    <!-- Temporary minimal page. The full landing page is a later task. -->
  </section>
</template>
