import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: ['@nuxtjs/supabase'],

  css: ['~/assets/css/main.css'],

  vite: {
    plugins: [tailwindcss()],
  },

  typescript: {
    strict: true,
  },

  supabase: {
    url: process.env.SUPABASE_URL,
    // Only the public (anon / publishable) key belongs here. It is sent to the browser.
    key: process.env.SUPABASE_ANON_KEY,
    // No generated database types yet.
    types: false,
    redirect: true,
    redirectOptions: {
      login: '/login',
      callback: '/confirm',
      // Everything else requires a signed-in user.
      exclude: ['/', '/register', '/confirm'],
    },
  },
})
