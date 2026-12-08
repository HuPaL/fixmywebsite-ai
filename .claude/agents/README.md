# FixMyWebsite AI — Claude Code Subagents

Copy the `.claude/agents/` directory into the root of the FixMyWebsite AI repository.

## Included agents

- `architect` — architecture and implementation planning (read-only)
- `frontend-developer` — Nuxt/Vue UI implementation
- `backend-developer` — API, Supabase, auth, and data layer
- `crawler-specialist` — Playwright crawler and browser-worker safety
- `ai-engineer` — Claude integration, prompts, structured outputs, and fixes
- `qa-engineer` — automated testing and regression coverage
- `security-reviewer` — read-only application security review

## How to use

Claude Code discovers project subagents from `.claude/agents/`. Start Claude Code from the repository root. Ask the main Claude agent to delegate a task, for example:

> Inspect the audit creation flow. Ask the architect to review the design, then have the backend developer implement the API and the QA engineer add tests. Coordinate changes and run verification.

You can also ask for a specific agent by name:

> Use the crawler-specialist to review the crawler's SSRF protections.

## Important

- Subagents receive their own context and return findings to the main agent.
- The main agent should coordinate overlapping edits and integrate the results.
- Read-only agents (`architect`, `security-reviewer`) are intended to analyze and report, not change code.
- These agents are project guidance, not a substitute for code review, runtime security controls, or human approval.
- Model is set to `inherit` so agents use the model configured for the current Claude Code session.

## Suggested delegation policy

1. Architecture review before large cross-cutting changes.
2. Implement one bounded area at a time.
3. Ask QA to verify the implementation.
4. Ask security-reviewer to review security-sensitive changes.
5. Main agent summarizes changed files, test results, and unresolved risks.
