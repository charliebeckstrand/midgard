---
paths:
  - "**/*.md"
  - "**/*.{ts,tsx,mts,cts}"
---

## 12. Documentation

The clauses for Markdown only are in [`12-documentation-markdown.md`](12-documentation-markdown.md).

12.1 Each symbol that a barrel re-exports carries TSDoc in the house voice ([CLAUDE.md](../../../CLAUDE.md) §2), on its declaration.
The first sentence states what the symbol is, and each prop and event has a summary.
Add `@param`, `@returns`, `@defaultValue`, `@remarks`, and `@see` where they add to the signature; do not restate the type.
A comment names only files and targets that exist, and gives no count that changes with the code.
A name that only `ui` reads takes no barrel entry, and is `@internal`.
`tsdoc-coverage-boundary.test.ts`, `prop-summaries-boundary.test.ts`, `default-tags-boundary.test.ts`, `default-value-boundary.test.ts`, `comment-reference-boundary.test.ts`, and `internal-barrel-boundary.test.ts` hold the rules, and their headers give the forms.

12.2 The curated docs in [`packages/ui/docs/`](../../../packages/ui/docs) index the `ui` surface.
A change that adds, removes, or renames an export updates the matching doc in the same commit (`surface-index-boundary.test.ts`).
An entry has at most 300 characters, and does not copy the TSDoc.
[`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md) is the hub, so keep its surface map and its §2 boundary current.

12.6 A comment gives the reason for the code.
It names no audit and no plan (§12.4, §12.5), and it records no measured time, which goes in the commit or the pull request.
A benchmark records its findings in a dated section of the file of its area in [`packages/ui/src/__benchmarks__/browser/findings/`](../../../packages/ui/src/__benchmarks__/browser/findings).
