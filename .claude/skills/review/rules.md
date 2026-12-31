# Review rules

This file is the one rule set of a review of a change.
The [`reviewer`](../../agents/reviewer.md) agent applies it for the [`review`](SKILL.md) skill, and the `Claude review` workflow applies it to each pull request.
The [`rubric`](../rubric/SKILL.md) skill defines a defect, its kind, and the fix order.

## 1. Inputs

1.1 Read CLAUDE.md, STE.md, the [`workflow`](../workflow/SKILL.md) skill, and the `rubric` skill.

1.2 CONVENTIONS.md is an index of rule files in `.claude/rules/conventions/`, each with the paths that it covers.
Read each rule file whose paths match a file that the diff changes.
Read the README.md of each package or app that the diff touches.

1.3 Read the diff against the base branch, the title, and the full description.
Read a changed file in full when the diff alone does not show the effect of a change.

## 2. Findings

2.1 Report only a defect that a row of this table names, with the severity of its row:

| Severity | Defects |
|---|---|
| Important | A bug, a wrong result, a security problem, or a regression. A changed behavior with no test that fails without the change (`workflow` §1.1). A break of a rule of CLAUDE.md, of the `workflow` skill, or of a rule file of §1.2, except a break that `rubric` §6.3 lists. |
| Nit | A break that `rubric` §6.3 lists, such as a break of STE.md or a stray from the scale. A false or unsupported claim or a material omission in the title or description (§3). |

2.2 Write each finding as a claim of `rubric` §1, with the kind of `rubric` §6.
For each behavior that a finding names, cite the `path:line` of the code that does it, not an inference from a name.
Do not report an item that `rubric` §2.2 to §2.5 excludes.

2.3 Challenge each finding before you report it (CLAUDE.md §1.5).
Drop a finding that is only a different way to write the same code.
Also drop a finding that you cannot support from the code.
Do not restate the diff, and do not praise.

2.4 Report each Important finding first, in the order of `rubric` §7.
Then report at most three Nits.

2.5 Always check these items:

- Each changed behavior has a test that fails without the change (`workflow` §1.1).
- A changed public export of `ui` has current TSDoc, and the related surface index in `packages/ui/docs` changes in the same commit (`workflow` §2.1).
- No sentence in Markdown, TSDoc, or a comment is false after the change (`workflow` §2.2).
  Read the full block around each changed line, because a new clause can make the next sentence false.
- The text that the change adds or edits obeys STE.md, and it has no em dash (CLAUDE.md §2.3, §2.4).
- The title and the description agree with the diff.
  For each sentence that gives a value, a cause, or an effect, look for an input or a branch that makes it false.
  A word such as "each", "only", or "never" is true only when it holds on every branch.

## 3. The description

3.1 Explain what changes and why.
State how you checked the change and which material risks or gaps remain (CLAUDE.md §1.6).
Only claim results that apply to the final diff.
Name each adjacent issue (CLAUDE.md §1.2).
Use plain language in any format.

3.2 Check the claims against the diff and the available evidence.
Examine each reported gap as far as your tools permit.
Leave the tests, gates and builds of CI to CI.

Report an omission only when it can mislead a reviewer about the change, its risks or its verification.
Do not infer that the author skipped a check from silence alone.
Do not require headings, a history of the review or a list of alternatives.
A defect in the code or a gap in the tests keeps its own severity under §2.1, even when the author reports it.
