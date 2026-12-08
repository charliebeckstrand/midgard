---
paths:
  - "**/*.md"
  - "packages/shared/src/__tests__/workspace/sentence-line-boundary.test.ts"
---

## 12. Documentation: Markdown

12.3 Audits under [`packages/ui/docs/audits/`](../../../../packages/ui/docs/audits) are point-in-time sweeps of one area or one lens, named `{date}-{TOPIC}-AUDIT.md`.

12.4 An audit is a living record while it holds an open finding.
Resolve each row in place with the pull request that closed it, and delete the file once every finding is resolved.
Never name an audit from code, or from a document that outlives it.

12.5 A plan under [`packages/ui/docs/plans/`](../../../../packages/ui/docs/plans) records one decision, named `{date}-{TOPIC}-PLAN.md`.
Delete it when the last step lands, after you move each fact that is still true to a document that lasts.
Never name a plan from code, or from a document that outlives it.

12.7 A Markdown file uses CommonMark and GitHub tables, with no raw HTML, alerts, or footnotes.
Each sentence of prose starts a new line; run `pnpm --filter shared rewrap` after you edit Markdown (`sentence-line-boundary.test.ts`).
