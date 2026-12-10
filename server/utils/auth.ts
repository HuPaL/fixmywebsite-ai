import type { H3Event } from 'h3'
import { serverSupabaseUser } from '#supabase/server'

/** Derives the caller's identity from the session cookie. Never reads a user id from the request. */
export async function requireUserId(event: H3Event): Promise<string> {
  let claims: { sub?: string } | null = null
  try {
    claims = await serverSupabaseUser(event)
  }
  catch {
    claims = null
  }
  if (!claims?.sub) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', data: { code: 'unauthorized' } })
  }
  return claims.sub
}
