import type { AuditListItem } from '#shared/schemas/audit'

interface ApiErrorData { data?: { message?: string, code?: string } }

export function apiErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { data?: ApiErrorData })?.data?.data?.message
  return typeof message === 'string' && message ? message : fallback
}

export function useAudits() {
  // The cookie is forwarded to the server route during SSR by useFetch.
  const { data, status, error, refresh } = useFetch<{ data: AuditListItem[] }>('/api/audits', {
    key: 'audits',
    default: () => ({ data: [] }),
  })

  const audits = computed(() => data.value.data)

  async function createAudit(url: string): Promise<{ error: string | null }> {
    try {
      await $fetch('/api/audits', { method: 'POST', body: { url } })
    }
    catch (e) {
      return { error: apiErrorMessage(e, 'We could not start the audit. Please try again.') }
    }
    await refresh()
    return { error: null }
  }

  return { audits, status, error, refresh, createAudit }
}
