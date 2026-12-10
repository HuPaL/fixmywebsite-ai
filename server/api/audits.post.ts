import { z } from 'zod'
import { serverSupabaseClient } from '#supabase/server'
import { createAuditSchema, type AuditListItem } from '#shared/schemas/audit'

const LIMIT_MESSAGES: Record<string, string> = {
  audit_limit_active: 'You already have the maximum number of audits in progress. Wait for one to finish.',
  audit_limit_daily: 'You reached the daily audit limit. Try again later.',
}

export default defineEventHandler(async (event) => {
  const userId = await requireUserId(event)

  const parsed = createAuditSchema.safeParse(await readBody(event).catch(() => null))
  if (!parsed.success) {
    const message = z.flattenError(parsed.error as z.ZodError<{ url: unknown }>).fieldErrors.url?.[0]
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid input',
      data: { code: 'invalid_input', message: message ?? 'Enter a valid public website URL' },
    })
  }

  // The user id comes from the session; RLS and the audit guard triggers still apply.
  // Generated DB types are not set up yet (supabase.types is false), so the table type is untyped here.
  const client = await serverSupabaseClient<any>(event)
  const { data, error } = await client
    .from('audits')
    .insert({ user_id: userId, url: parsed.data.url })
    .select('id, url, status, score_overall, created_at')
    .single()

  if (error) {
    const limit = Object.keys(LIMIT_MESSAGES).find(key => error.message.includes(key))
    if (limit) {
      throw createError({
        statusCode: 429,
        statusMessage: 'Rate limited',
        data: { code: limit, message: LIMIT_MESSAGES[limit] },
      })
    }
    console.error(JSON.stringify({ level: 'error', event: 'audits.create', code: error.code }))
    throw createError({ statusCode: 500, statusMessage: 'Internal error', data: { code: 'internal' } })
  }

  setResponseStatus(event, 201)
  return { data: data as AuditListItem }
})
