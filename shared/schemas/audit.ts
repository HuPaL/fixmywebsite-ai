import { z } from 'zod'

export const AUDIT_URL_MAX_LENGTH = 2048

export type AuditStatus = 'queued' | 'running' | 'completed' | 'failed'

/** Row shape returned by GET /api/audits (a deliberate subset of the table). */
export interface AuditListItem {
  id: string
  url: string
  status: AuditStatus
  score_overall: number | null
  created_at: string
}

/** Row shape returned by GET /api/audits/:id. */
export interface AuditDetail extends AuditListItem {
  score_seo: number | null
  score_performance: number | null
  score_accessibility: number | null
  score_ux: number | null
  error_code: string | null
  started_at: string | null
  finished_at: string | null
}

export const auditIdSchema = z.uuid()

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.home.arpa']

function isBlockedIpv4(octets: number[]): boolean {
  const [a, b, c] = octets as [number, number, number, number]
  return (
    a === 0 // "this" network
    || a === 10
    || a === 127 // loopback
    || (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT
    || (a === 169 && b === 254) // link-local, cloud metadata
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 0 && c === 0)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19))
    || a >= 224 // multicast, reserved, broadcast
  )
}

/**
 * Literal-only check on a URL hostname (as produced by the WHATWG URL parser, which
 * already normalizes decimal/hex/octal IPv4 forms to dotted decimal).
 * This is NOT SSRF protection: DNS resolution, redirects and rebinding are the
 * crawler's job. It only rejects hosts that are obviously internal.
 */
export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')

  // Every IPv6 literal is rejected; audited sites are reached by domain name.
  if (host.startsWith('[') || host.includes(':')) return true

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (ipv4) return isBlockedIpv4(ipv4.slice(1).map(Number))

  if (host === 'localhost' || BLOCKED_SUFFIXES.some(suffix => host.endsWith(suffix))) return true
  // Single-label names (e.g. "intranet") resolve only on internal networks.
  return !host.includes('.')
}

/** Returns a normalized URL string, or null when the input is not an acceptable public http(s) URL. */
export function normalizeAuditUrl(input: string): string | null {
  const value = input.trim()
  if (!value || value.length > AUDIT_URL_MAX_LENGTH || /[\s\u0000-\u001f\u007f]/.test(value)) return null

  // Accept "example.com" by assuming https, but never rewrite other schemes.
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[^/?#]*:\d+(?:[/?#]|$)/.test(value)
  let url: URL
  try {
    url = new URL(hasScheme ? value : `https://${value}`)
  }
  catch {
    return null
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  if (!url.hostname || isBlockedHostname(url.hostname)) return null
  if (url.href.length > AUDIT_URL_MAX_LENGTH) return null

  url.hash = ''
  return url.href
}

export const auditUrlSchema = z
  .string()
  .min(1, 'Enter a website URL')
  .max(AUDIT_URL_MAX_LENGTH, 'This URL is too long')
  .transform((value, ctx) => {
    const normalized = normalizeAuditUrl(value)
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid public website URL, for example https://example.com' })
      return z.NEVER
    }
    return normalized
  })

export const createAuditSchema = z.object({ url: auditUrlSchema })

export type CreateAuditInput = z.input<typeof createAuditSchema>
