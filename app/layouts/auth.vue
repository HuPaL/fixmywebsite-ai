<template>
  <div class="flex min-h-screen flex-col items-center justify-center bg-navy-950 px-4 py-8">
    <NuxtLink to="/" class="mb-6 text-lg font-semibold text-white focus:outline-2 focus:outline-offset-2 focus:outline-green-400">
      FixMyWebsite <span class="text-green-400">AI</span>
    </NuxtLink>

    <main id="main" class="w-full max-w-sm rounded-lg bg-white p-6 shadow-lg">
      <slot />
    </main>
  </div>
</template>
