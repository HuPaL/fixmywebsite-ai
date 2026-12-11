import { describe, expect, it } from 'vitest'
import { auditIdSchema, createAuditSchema, isBlockedHostname, normalizeAuditUrl } from '../../shared/schemas/audit'

describe('normalizeAuditUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com/'],
    ['  http://example.com/path?q=1  ', 'http://example.com/path?q=1'],
    ['example.com', 'https://example.com/'],
    ['example.com:8080/x', 'https://example.com:8080/x'],
    ['https://example.com/a#frag', 'https://example.com/a'],
    ['HTTPS://EXAMPLE.COM', 'https://example.com/'],
    ['https://8.8.8.8', 'https://8.8.8.8/'],
    ['https://172.32.0.1', 'https://172.32.0.1/'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeAuditUrl(input)).toBe(expected)
  })

  it.each([
    '', '   ', 'ftp://example.com', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x',
    'https://user:pass@example.com', 'https://user@example.com',
    'https://exa mple.com', 'https://example.com/a\nb', 'https://', 'http://',
    'http://localhost', 'http://LOCALHOST:3000', 'http://app.localhost', 'http://printer.local',
    'http://metadata.internal', 'http://intranet', 'http://localhost.',
    'http://127.0.0.1', 'http://127.1', 'http://2130706433', 'http://0x7f000001', 'http://0177.0.0.1',
    'http://0.0.0.0', 'http://10.0.0.1', 'http://172.16.0.1', 'http://172.31.255.255',
    'http://192.168.1.1', 'http://169.254.169.254', 'http://100.64.0.1', 'http://198.18.0.1',
    'http://224.0.0.1', 'http://255.255.255.255',
    'http://[::1]', 'http://[::]', 'http://[fd00::1]', 'http://[::ffff:127.0.0.1]', 'http://[2001:db8::1]',
  ])('rejects %j', (input) => {
    expect(normalizeAuditUrl(input)).toBeNull()
  })

  it('rejects URLs longer than 2048 characters', () => {
    expect(normalizeAuditUrl(`https://example.com/${'a'.repeat(2048)}`)).toBeNull()
  })

  it('output passes the database URL constraints', () => {
    const out = normalizeAuditUrl('https://example.com/a b')
    // whitespace is rejected up front, so no output reaches the table
    expect(out).toBeNull()
    const good = normalizeAuditUrl('https://example.com/a%20b')!
    expect(good).toMatch(/^https?:\/\//)
    expect(good).not.toMatch(/[\s\u0000-\u001f]/)
    expect(good).not.toMatch(/^https?:\/\/[/\\]*[^/?#]*@/)
  })
})

describe('isBlockedHostname', () => {
  it('allows public names and addresses', () => {
    expect(isBlockedHostname('example.com')).toBe(false)
    expect(isBlockedHostname('sub.example.co.uk')).toBe(false)
    expect(isBlockedHostname('93.184.216.34')).toBe(false)
  })
})

describe('createAuditSchema', () => {
  it('returns the normalized url', () => {
    expect(createAuditSchema.parse({ url: 'example.com' })).toEqual({ url: 'https://example.com/' })
  })

  it('reports a clear message for an empty value', () => {
    const r = createAuditSchema.safeParse({ url: '' })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.message).toBe('Enter a website URL')
  })

  it('reports a clear message for an internal host', () => {
    const r = createAuditSchema.safeParse({ url: 'http://localhost' })
    expect(r.error?.issues[0]?.message).toMatch(/valid public website URL/)
  })

  it('ignores extra fields such as user_id', () => {
    const r = createAuditSchema.parse({ url: 'example.com', user_id: 'x', status: 'completed' })
    expect(Object.keys(r)).toEqual(['url'])
  })
})

describe('auditIdSchema', () => {
  it('accepts a uuid and rejects other values', () => {
    expect(auditIdSchema.safeParse('3f1c2a4e-5b6d-4e8f-9a0b-1c2d3e4f5a6b').success).toBe(true)
    for (const bad of ['', '123', 'not-a-uuid', "1' or '1'='1"]) {
      expect(auditIdSchema.safeParse(bad).success).toBe(false)
    }
  })
})
