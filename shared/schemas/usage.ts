/** Response shape of GET /api/usage: factual usage for the current UTC calendar month. */
export interface UsageSummary {
  /** ISO timestamp of the first instant of the counted period (UTC month start). */
  periodStart: string
  auditsCreated: number
  aiRequests: number
  inputTokens: number
  outputTokens: number
  estimatedCostUsd: number
}

/** Row shape selected from audit_usage for ai_request records. */
export interface AiUsageRow {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens: number
  cache_read_input_tokens: number
  // numeric columns can arrive as strings or numbers depending on the driver
  estimated_cost_usd: number | string
}

export function utcMonthStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

/** Sums AI token usage. Cached input tokens count as input tokens. */
export function sumAiUsage(rows: AiUsageRow[]) {
  let inputTokens = 0
  let outputTokens = 0
  let cost = 0
  for (const row of rows) {
    inputTokens += row.input_tokens + row.cache_creation_input_tokens + row.cache_read_input_tokens
    outputTokens += row.output_tokens
    cost += Number(row.estimated_cost_usd) || 0
  }
  return { inputTokens, outputTokens, estimatedCostUsd: Math.round(cost * 1e6) / 1e6 }
}
