import { serverSupabaseClient } from '#supabase/server'
import { auditIdSchema, type AuditDetail } from '#shared/schemas/audit'

export default defineEventHandler(async (event) => {
  await requireUserId(event)

  const id = auditIdSchema.safeParse(getRouterParam(event, 'id'))
  if (!id.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid input', data: { code: 'invalid_input' } })
  }

  // User-scoped client: Row Level Security hides other users' audits, so they look like "not found".
  const client = await serverSupabaseClient<any>(event)
  const { data, error } = await client
    .from('audits')
    .select('id, url, status, score_overall, score_seo, score_performance, score_accessibility, score_ux, error_code, created_at, started_at, finished_at')
    .eq('id', id.data)
    .maybeSingle()

  if (error) {
    console.error(JSON.stringify({ level: 'error', event: 'audits.get', code: error.code }))
    throw createError({ statusCode: 500, statusMessage: 'Internal error', data: { code: 'internal' } })
  }
  if (!data) {
    throw createError({ statusCode: 404, statusMessage: 'Not found', data: { code: 'not_found' } })
  }

  return { data: data as AuditDetail }
})
