import type { UsageSummary } from '#shared/schemas/usage'

export function useUsage() {
  const { data, status, error, refresh } = useFetch<{ data: UsageSummary }>('/api/usage', {
    key: 'usage',
    default: () => ({ data: null as unknown as UsageSummary }),
  })

  const usage = computed<UsageSummary | null>(() => data.value?.data ?? null)
  return { usage, status, error, refresh }
}
