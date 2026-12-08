# Review

This file is the one rule set of a review of a change.
The [`reviewer`](agents/reviewer.md) agent applies it.
The [`review`](skills/review/SKILL.md) skill runs that agent before a pull request opens ([`workflow`](skills/workflow/SKILL.md) §5), and the `Claude review` workflow reviews each pull request.
The workflow restores `.claude/` and CLAUDE.md from the base branch, so a pull request cannot change this file for its own review.
A `pull_request` run reads the workflow file of the pull request, so a pull request that changes the workflow can change its own review.

## 1. Inputs

1.1 Read CLAUDE.md, STE.md, the [`workflow`](skills/workflow/SKILL.md) skill, and the [`rubric`](skills/rubric/SKILL.md) skill.

1.2 CONVENTIONS.md is an index of rule files in `.claude/rules/conventions/`, each with the paths that it covers.
Read each rule file whose paths match a file that the diff changes.

1.3 Read the README.md of each package or app that the diff touches.

1.4 Read the diff against the base branch, the title, and the description up to its `## Review` section (§3.2).
Read a changed file in full when the diff alone does not show the effect of a change.

## 2. Findings

2.1 Report only a defect that you can name:

- a bug, a wrong result, or an edge case that fails;
- a security problem;
- a regression;
- a changed behavior with no test that fails without the change (`workflow` §1.1);
- a break of a rule in CLAUDE.md, STE.md, the `workflow` skill, or a rule file of 1.2;
- a title or a description that does not agree with the diff.

2.2 Give each finding the file, the concrete input or state that fails, and the wrong result (`rubric` §1).
Quote the written rule when one applies (`rubric` §2.1).

2.3 Do not report an item of `rubric` §2.3 or §2.4.
Do not restate the diff, and do not praise.

2.4 Challenge each finding before you report it (CLAUDE.md §1.5).
Drop a finding that is only a different way to write the same code.
Also drop a finding that you cannot support from the code.

2.5 A behavior claim cites the `path:line` of the code that does it, not an inference from a name.

2.6 Give each finding one of two severities:

| Severity | Findings |
|---|---|
| Important | A bug, a wrong result, a security problem, or a regression. A changed behavior with no test that fails without the change. A break of a rule of CLAUDE.md, of the `workflow` skill, or of a rule file, except a break that `rubric` §6.3 lists. |
| Nit | Each other finding that §2.1 permits. Examples are a break of STE.md, a stray from the scale, and a description that does not agree with the diff. |

2.7 Give each finding the kind of `rubric` §6.
Put the Important findings first, in the order of `rubric` §7.

2.8 Report at most three Nits in a review.
Report each Important finding.

2.9 Always check these items:

- Each changed behavior has a test that fails without the change (`workflow` §1.1).
- A changed public export of `ui` has current TSDoc, and the related surface index in `packages/ui/docs` changes in the same commit (`workflow` §2.1).
- No sentence in Markdown, TSDoc, or a comment is false after the change (`workflow` §2.2).
- The text that the change adds or edits obeys STE.md, and it has no em dash (CLAUDE.md §2.3, §2.4).
- The title and the description agree with the diff.

## 3. The description

3.1 This section is the one rule set of the description of a pull request.
The author writes to it, and each review reads by it.
The description tells what the diff changes against the base branch, and why.
It names each adjacent issue (CLAUDE.md §1.2), and it ends with a `## Review` section.
It names each check that the author did not do only under `Not verified` in that section.
Each sentence of the description, the `## Review` section included, is true of the final diff.
When a sentence says that a check ran, that check ran on the code of the final diff.
The `review` skill writes the `## Review` section from the record of its rounds (`workflow` §5).
When the change has no behavior, the author can skip the skill (`workflow` §5.2).
Then the author writes the section, and its `Not verified` part names the skip and its reason.
The section has the four parts of the table, in this order.
Each part is one list item that starts with its label and a colon.
A part with no item holds the word "None".
A part with one item, or with "None", keeps it on the same line.
A part with two or more items puts each item on its own line, in a nested list:

```md
## Review

- Fixed:
  - <finding> in `<file>`. Reach: <places searched, or an area for a wider look>.
  - <finding> in `<file>`. Reach: <places searched>.
- Rejected: <finding>, because <reason>.
- Look again: None
- Not verified: <check>, because <reason>.
```

This form is the one source of the section.
Other files point to it and do not restate it.

| Part | Each item gives |
|---|---|
| Fixed | The finding and the file of the fix. Then the reach of the cause (CLAUDE.md §1.4): the places that you searched, or an area for a wider look. |
| Rejected | The finding and the reason under CLAUDE.md §1.5. |
| Look again | An area or a risk that needs a second view, and the reason. |
| Not verified | A check that the author did not do and that the CI of the pull request does not do (CLAUDE.md §1.6). Examples are a browser check and an input that the author could not make. |

3.2 Each review reads the `## Review` section only after it has its own findings, so the claims of the author do not steer its review.
Then it uses the section to extend its review.
It checks each fix, and it reads each area that a Fixed or a Look again item names.
It does each Not verified check that its tools permit.
It does not run a test, a gate, a build, or another check of the CI.
It does not report that it did not run one, because the CI of the pull request runs these checks.
The `reviewer` agent and the `Claude review` workflow both do these steps.

3.3 The review reports only its own findings (§2).
It does not restate, grade, or agree with an item of the section.
When a finding concerns an item, the finding cites the item.
The layout of the section, such as its labels, its list form, and its order, is not a finding.
A missing section and a missing part are findings.
An item that is not true is a finding.
An item that leaves out a field of the table of §3.1 is a finding, such as a Fixed item with no reach.
An item that the part does not need is not a finding, such as a Not verified check that CI also does.
When a finding matches a Rejected item, the review reports it only when the reason of the item is not correct.
That finding tells why the reason is not correct.
A description with no `## Review` section breaks `workflow` §5.2, so it is a finding (§2.1).
A skip of the `review` skill for a change that has behavior also breaks `workflow` §5.2, so it is a finding.
