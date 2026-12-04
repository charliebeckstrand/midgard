---
paths:
  - "**/*.md"
  - "**/*.{ts,tsx,mts,cts}"
---

## 12. Documentation

12.1 Public-surface symbols carry TSDoc.
Each symbol that a barrel re-exports opens with a doccomment in the house voice ([CLAUDE.md](../../../CLAUDE.md) §2).
The doccomment is on a declaration, because an editor shows none on an export specifier or on a destructured tuple.
`tsdoc-coverage-boundary.test.ts` holds the rule.
The first sentence states what the symbol is.
Each prop and each event of a component has a summary, except `className` and `children`.
A `@defaultValue` tag is not a summary, and `prop-summaries-boundary.test.ts` holds the rule.
Add `@param` and `@returns` where the signature is not self-evident.
Add `@defaultValue` on a defaulted optional field, `@remarks` for caveats, and `@see {@link …}` for cross-links.
Each optional prop whose type is a union of literals has a `@defaultValue` tag, except a density step.
The tag is the default as code, such as `'md'`, or a sentence.
`default-tags-boundary.test.ts` gives the forms of the sentence.
A default from the catalog gives its English text in the language of the reader.
An example is ``` `'Clear'`, in the language of the reader. ``` `default-value-boundary.test.ts` holds each tag equal to the default that the component or its recipe applies.
A number prop that the component holds inside a range has a `@minimum` and a `@maximum` tag.
Its prose gives the same range, and the component clamps the value with `clamp`.
A prop that has an effect on one kind of device only has a `@media` tag: `phone` (`PHONE_QUERY`) or `hover`.
A comment that names a test file, a benchmark file, or a `{@link}` target names something that exists in the package.
`comment-reference-boundary.test.ts` holds both references.
A comment, a TSDoc block, or a document gives no count that changes with the code, such as the number of files, callers, or tests.
Give the reason, not the number.
A count of a past event, or of the code next to the comment, does not change.

Do not restate the type or document a self-evident field.
A barrel exports the subject of its unit, such as a component with its props type, or a hook that an app imports.
It also exports each type or hook that the signature of a barreled export needs.
A name that only `ui` reads takes no barrel entry, also when many files of `ui` read it.
Mark each other documented name `@internal`; the tag and a barrel entry exclude each other.
`tsdoc-coverage-boundary.test.ts` and `internal-barrel-boundary.test.ts` gate the rule.
Standard: [TSDoc](https://tsdoc.org).

12.2 The curated docs in [`packages/ui/docs/`](../../../packages/ui/docs) are the quick-glance index of the `ui` surface.
`COMPONENTS`, `MODULES`, `STRUCTURE`, `LAYOUTS`, `HOOKS`, `PRIMITIVES`, `PROVIDERS`, `SERVER`, and `CORE` index the public surface.
`RECIPES` and `UTILITIES` index the package-internal layers (§9.1).

A change that adds, removes, or renames an export updates the matching doc in the same commit.
A new component goes in `COMPONENTS.md` under its domain bucket; any other new export gets a one-line summary in its doc.
An entry says what the unit is and where to look, in at most 300 characters.
The TSDoc of the unit is the one record of its behavior, props, and defaults, so an index does not copy it.
`surface-index-boundary.test.ts` checks every doc except `RECIPES` for a missing entry, and every doc for a long entry.
[`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md) is the hub, so keep its surface map and its §2 boundary current.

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

12.6 A comment gives the reason for the code.
It does not record a measured time, such as the time that a build, a test, or a render took.
A measured time changes with the machine and with later code, so a comment that keeps it becomes wrong.
Write the reason in words that stay true, such as "most of the time of the suite".
Put the measurement in the commit message or the pull request, which keep its date.
The rule does not apply to a fixed value.
Examples are a configured timeout or delay, the 50 ms limit of a long task, and the length of a frame at 60 Hz.
A benchmark records its findings in a dated section of the file of its area in [`packages/ui/src/__benchmarks__/browser/findings/`](../../../packages/ui/src/__benchmarks__/browser/findings).
The bench file names that file and that section.
The [README](../../../packages/ui/src/__benchmarks__/browser/README.md) of the suite keeps the method and the commands, and lists the files of the areas.

12.7 A Markdown file uses standard syntax: CommonMark and GitHub tables.
It has no raw HTML, no alerts such as `> [!NOTE]`, and no footnotes.

Each sentence of prose starts a new line, and a line holds one sentence.
CommonMark renders the newline as a space, so the page does not change.
A diff then shows one sentence, and two changes to different sentences merge with no conflict.
A table row, a heading, and a code block stay as they are.
Run `pnpm --filter shared rewrap` after you edit Markdown.
`sentence-line-boundary.test.ts` holds the rule.
