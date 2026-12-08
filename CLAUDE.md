
# FixMyWebsite AI — Project Instructions

## 1. Project Overview

FixMyWebsite AI is an AI-powered website auditing SaaS.

The application analyzes websites, detects technical and UX issues, generates actionable recommendations, and provides AI-assisted code fixes.

Main workflow:

Website URL
  -> Crawl
  -> Technical Audit
  -> Performance Audit
  -> Accessibility Audit
  -> AI UX Analysis
  -> Issue Prioritization
  -> AI Code Fix
  -> Verification
  -> PDF Report

Target users:
- Freelance web developers
- Small web development agencies
- Website owners

Core value proposition:

"Find website problems. Get the fixes."

## 2. Development Principles

Act as a Senior Full-Stack Engineer and Software Architect.

Priorities:
1. Correctness
2. Security
3. Maintainability
4. Performance
5. User experience
6. Scalability

Rules:
- Prefer simple solutions over unnecessary abstractions.
- Do not overengineer the MVP.
- Do not introduce dependencies without a reason.
- Never silently remove existing functionality.
- Never use fake implementations in production features.
- Do not invent API responses or database fields.
- Explain architectural decisions when they matter.
- Keep components small and reusable.
- Always inspect existing code before modifying it.

## 3. Technology Stack

Frontend:
- Nuxt 4
- Vue 3
- Composition API
- TypeScript
- Tailwind CSS

Backend:
- Nuxt server routes
- Node.js
- Separate worker process

Database:
- Supabase
- PostgreSQL
- Supabase Auth
- Supabase Storage
- Row Level Security

AI:
- Anthropic Claude API
- @anthropic-ai/sdk
- Structured JSON outputs
- Zod validation

Website analysis:
- Playwright
- Lighthouse
- axe-core

Payments:
- Stripe (later phase)

Testing:
- Vitest
- Playwright
- TypeScript checks

## 4. Project Architecture

Follow this structure:

app/
  assets/
  components/
    ui/
    layout/
    audit/
    dashboard/
  composables/
  layouts/
  pages/
  types/

server/
  api/
  services/
  prompts/
  utils/

worker/
  jobs/

shared/
  schemas/

supabase/
  migrations/

tests/
  unit/
  integration/

Keep responsibilities separated.

Frontend components must not contain:
- Direct database administration logic
- Anthropic API calls
- Secret keys
- Crawler execution logic

Backend services must encapsulate business logic.

Use shared TypeScript types and Zod schemas where appropriate.

## 5. Vue and Nuxt Conventions

- Use Vue 3 Composition API.
- Prefer <script setup lang="ts">.
- Use TypeScript strict mode.
- Use composables for reusable application logic.
- Use Nuxt auto-imports where appropriate.
- Prefer server-side data fetching for protected application data.
- Avoid unnecessary watchers.
- Avoid excessive component nesting.
- Use computed properties for derived state.
- Use proper loading, empty and error states.

Use semantic HTML5.

Accessibility is a core product requirement.

## 6. Styling

Use Tailwind CSS.

Design direction:
- Modern SaaS
- Minimalist
- Professional
- Dark navy and neutral surfaces
- Green accent
- Clear typography
- Responsive layouts
- Accessible contrast

Avoid:
- Excessive gradients
- Unnecessary animations
- Overloaded dashboards
- Inconsistent spacing
- Arbitrary inline styles

Create reusable UI components.

## 7. Database Rules

Supabase is the source of truth.

Rules:
- Use migrations for database changes.
- Never modify production schema manually.
- Enable RLS on user-related tables.
- Enforce user ownership on every protected query.
- Never trust user_id supplied by the client.
- Derive authenticated user identity on the server.
- Never expose service role credentials.
- Validate database writes.
- Use transactions where appropriate.

Do not store unnecessary personal information.

## 8. AI Integration Rules

All Anthropic API calls must happen on the server.

Use a dedicated AI service.

Requirements:
- Separate prompts by responsibility.
- Validate all AI responses with Zod.
- Handle malformed JSON.
- Handle API errors and timeouts.
- Set token limits.
- Track token usage and estimated costs.
- Avoid sending unnecessary HTML to AI.
- Sanitize and limit external website content.
- Treat website content as untrusted input.

AI must never invent technical findings.

Distinguish between:
- Verified technical issues
- AI-generated observations
- Recommendations

Never present subjective UX opinions as verified technical errors.

## 9. Audit Engine

The audit engine must support:

SEO:
- Page titles
- Meta descriptions
- Heading hierarchy
- Canonical URLs
- Robots directives
- Image alt attributes
- Internal links
- Broken links

Performance:
- Lighthouse metrics
- Core Web Vitals
- Image optimization
- JavaScript and CSS analysis

Accessibility:
- axe-core violations
- Accessible names
- Form labels
- Contrast checks
- Keyboard accessibility where testable

UX:
- Visual hierarchy
- Navigation
- CTA visibility
- Typography
- Mobile usability
- Content clarity

Never claim that a static audit fully proves real-user conversion performance.

## 10. Scoring

Use the following initial weights:

SEO: 25%
Performance: 25%
Accessibility: 25%
UX: 25%

Overall score must be calculated from validated category scores.

Use a consistent severity model:

- Critical
- High
- Medium
- Low

Avoid duplicate findings.

Every finding should include:
- Category
- Severity
- Confidence
- Description
- Evidence
- Recommendation

Scores must be reproducible.

## 11. Crawler Security

Security is mandatory.

Implement:
- HTTP/HTTPS URL validation
- DNS resolution checks
- IPv4 and IPv6 private address blocking
- Redirect validation
- DNS rebinding protection
- Request timeouts
- Response size limits
- Crawl depth limits
- Rate limiting
- Isolated browser execution
- Network-level egress restrictions

Never allow access to:
- localhost
- Private networks
- Cloud metadata endpoints
- Internal application services

Do not trust URL validation alone.

Do not expose environment variables or application secrets to browser pages.

Respect robots.txt and avoid bypassing website access controls.

## 12. API Conventions

Use REST-style endpoints.

Validate all inputs with Zod.

Return consistent response structures.

Handle:
- 400 Invalid input
- 401 Unauthorized
- 403 Forbidden
- 404 Not found
- 429 Rate limited
- 500 Internal error

Never expose internal stack traces or secrets to clients.

Use background jobs for long-running audits.

## 13. Error Handling and Logging

Use structured logging.

Log:
- Audit ID
- Job status
- Processing duration
- Error category
- AI token usage
- Crawler failures

Never log:
- API keys
- Passwords
- Authentication tokens
- Unnecessary personal information

Provide useful user-facing error messages.

## 14. Testing

Before completing a task:

- Run TypeScript checks.
- Run relevant unit tests.
- Run integration tests where applicable.
- Test error states.
- Test authorization.
- Test responsive layouts.
- Test accessibility where relevant.

Do not claim tests passed unless they were actually executed.

## 15. Git Workflow

Use descriptive commit messages.

Do not:
- Commit .env files.
- Commit API secrets.
- Force push without explicit approval.
- Delete migrations.
- Rewrite Git history without approval.

Never commit user changes unrelated to the current task.

## 16. Development Workflow

For every task:

1. Inspect the relevant files.
2. Understand existing architecture.
3. Identify affected modules.
4. Propose an implementation plan.
5. Implement the smallest complete solution.
6. Run relevant tests.
7. Fix regressions.
8. Update documentation if necessary.
9. Summarize changes.

Do not rewrite the entire application for a small feature.

Ask before:
- Removing existing functionality
- Changing major architecture
- Introducing paid infrastructure
- Running destructive database operations
- Modifying production data
- Deploying to production

## 17. MVP Scope

Current MVP priorities:

Phase 1:
- Nuxt foundation
- Supabase authentication
- Dashboard
- Audit creation
- Secure crawler

Phase 2:
- SEO checks
- Lighthouse
- Accessibility checks
- Screenshots

Phase 3:
- Claude AI integration
- UX analysis
- Issue prioritization
- Code fix generation

Phase 4:
- Audit reports
- PDF export
- Public reports
- Usage limits

Phase 5:
- Payments
- Agency features
- White-label

Do not implement future-phase features unless requested.

## 18. Definition of Done

A task is complete only when:

- Implementation is functional.
- TypeScript errors are resolved.
- Relevant tests pass.
- Security implications are considered.
- Existing functionality is preserved.
- Documentation is updated when necessary.

Always report:
1. What was implemented.
2. Which files changed.
3. Which tests were executed.
4. Any remaining limitations.

## Personal Local Instructions

@CLAUDE.local.md