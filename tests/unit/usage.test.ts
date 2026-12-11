import { describe, expect, it } from 'vitest'
import { sumAiUsage, utcMonthStart } from '../../shared/schemas/usage'

describe('utcMonthStart', () => {
  it('returns the first instant of the UTC month', () => {
    expect(utcMonthStart(new Date('2026-12-10T15:30:00Z')).toISOString()).toBe('2026-12-01T00:00:00.000Z')
    expect(utcMonthStart(new Date('2026-12-31T23:59:59Z')).toISOString()).toBe('2026-12-01T00:00:00.000Z')
  })
})

describe('sumAiUsage', () => {
  it('returns zeros for no rows', () => {
    expect(sumAiUsage([])).toEqual({ inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 })
  })

  it('sums tokens (including cache) and cost given as string or number', () => {
    const row = { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 10, cache_read_input_tokens: 5 }
    expect(sumAiUsage([
      { ...row, estimated_cost_usd: '0.000100' },
      { ...row, estimated_cost_usd: 0.0002 },
    ])).toEqual({ inputTokens: 230, outputTokens: 100, estimatedCostUsd: 0.0003 })
  })
})
