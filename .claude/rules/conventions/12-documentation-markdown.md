---
paths:
  - "**/*.md"
  - "packages/shared/src/__tests__/workspace/sentence-line-boundary.test.ts"
---

## 12. Documentation: Markdown

12.3 Audits under [`packages/ui/docs/audits/`](../../../packages/ui/docs/audits) are point-in-time sweeps of one area or one lens, named `{date}-{TOPIC}-AUDIT.md`; a documentation sweep is a `{date}-DOC-AUDIT.md`.

12.4 An audit is a living record while it holds an open finding: resolve each row in place, against the pull request that closed it.
Cite the pull request, not a branch commit, because a squash merge discards the branch.
Delete the file once every finding is resolved, because the pull requests it names hold the history.
Never name an audit from code, or from a document that outlives it; the reference dangles when the audit goes.

A resolution changes the status of the row and cites the pull request, and nothing else.
The outcome belongs in the pull request and its commit, which outlive the audit.
Change the prose of a row only when a fact in it no longer holds.
A mechanism that moved on `main` is such a fact.

12.5 A plan under [`packages/ui/docs/plans/`](../../../packages/ui/docs/plans) records one decision, named `{date}-{TOPIC}-PLAN.md`.
It is a living record while a step of it has not landed.
Progress lives in the pull requests that carry the work, not in the plan.
Delete the file when the last step lands, because the pull requests hold the history.
Never name a plan from code, or from a document that outlives it, as §12.4 says for an audit.

Edit the plan only when the decision changes.
Before you delete a plan, move each fact of it that is still true to a document that lasts.
Such a document is [`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md), a surface index, a module `ROADMAP.md`, or TSDoc.

12.7 A Markdown file uses standard syntax: CommonMark and GitHub tables.
It has no raw HTML, no alerts such as `> [!NOTE]`, and no footnotes.

Each sentence of prose starts a new line, and a line holds one sentence.
CommonMark renders the newline as a space, so the page does not change.
A diff then shows one sentence, and two changes to different sentences merge with no conflict.
A table row, a heading, and a code block stay as they are.
Run `pnpm --filter shared rewrap` after you edit Markdown.
`sentence-line-boundary.test.ts` holds the rule.
