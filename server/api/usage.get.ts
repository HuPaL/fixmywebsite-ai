import { serverSupabaseClient } from '#supabase/server'
import { sumAiUsage, utcMonthStart, type AiUsageRow, type UsageSummary } from '#shared/schemas/usage'

// Upper bound for rows summed in one request; far above realistic monthly AI usage per user.
const AI_ROWS_LIMIT = 5000

export default defineEventHandler(async (event) => {
  await requireUserId(event)

  // User-scoped client: Row Level Security limits audit_usage to the caller's own rows.
  const client = await serverSupabaseClient<any>(event)
  const periodStart = utcMonthStart().toISOString()

  const [audits, aiCount, aiRows] = await Promise.all([
    client.from('audit_usage').select('id', { count: 'exact', head: true })
      .eq('kind', 'audit_created').gte('created_at', periodStart),
    client.from('audit_usage').select('id', { count: 'exact', head: true })
      .eq('kind', 'ai_request').gte('created_at', periodStart),
    client.from('audit_usage')
      .select('input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens, estimated_cost_usd')
      .eq('kind', 'ai_request').gte('created_at', periodStart).limit(AI_ROWS_LIMIT),
  ])

  const failed = audits.error ?? aiCount.error ?? aiRows.error
  if (failed) {
    console.error(JSON.stringify({ level: 'error', event: 'usage.summary', code: failed.code }))
    throw createError({ statusCode: 500, statusMessage: 'Internal error', data: { code: 'internal' } })
  }

  const summary: UsageSummary = {
    periodStart,
    auditsCreated: audits.count ?? 0,
    aiRequests: aiCount.count ?? 0,
    ...sumAiUsage((aiRows.data ?? []) as AiUsageRow[]),
  }
  return { data: summary }
})
