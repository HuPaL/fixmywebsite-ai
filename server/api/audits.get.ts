import { serverSupabaseClient } from '#supabase/server'
import type { AuditListItem } from '#shared/schemas/audit'

const LIST_LIMIT = 50

export default defineEventHandler(async (event) => {
  await requireUserId(event)

  // User-scoped client: Row Level Security limits rows to the caller's own audits.
  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('audits')
    .select('id, url, status, score_overall, created_at')
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT)

  if (error) {
    console.error(JSON.stringify({ level: 'error', event: 'audits.list', code: error.code }))
    throw createError({ statusCode: 500, statusMessage: 'Internal error', data: { code: 'internal' } })
  }

  return { data: (data ?? []) as AuditListItem[] }
})
