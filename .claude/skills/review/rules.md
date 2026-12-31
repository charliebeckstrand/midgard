# Review rules

This file is the one rule set of a review of a change.
The [`reviewer`](../../agents/reviewer.md) agent applies it for the [`review`](SKILL.md) skill, and the `Claude review` workflow applies it to each pull request.
The [`rubric`](../rubric/SKILL.md) skill defines a defect, its kind, and the fix order.

## 1. Inputs

1.1 Read CLAUDE.md, STE.md, the [`workflow`](../workflow/SKILL.md) skill, and the `rubric` skill.

1.2 CONVENTIONS.md is an index of rule files in `.claude/rules/conventions/`, each with the paths that it covers.
Read each rule file whose paths match a file that the diff changes.
Read the README.md of each package or app that the diff touches.

1.3 Read the diff against the base branch, the title, and the description up to its `## Review` section (§3.2).
Read a changed file in full when the diff alone does not show the effect of a change.

## 2. Findings

2.1 Report only a defect that a row of this table names, with the severity of its row:

| Severity | Defects |
|---|---|
| Important | A bug, a wrong result, a security problem, or a regression. A changed behavior with no test that fails without the change (`workflow` §1.1). A break of a rule of CLAUDE.md, of the `workflow` skill, or of a rule file of §1.2, except a break that `rubric` §6.3 lists. |
| Nit | A break that `rubric` §6.3 lists, such as a break of STE.md or a stray from the scale. A title or a description that does not agree with the diff. |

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
- Each choice of the diff that needs a Decided item has one (§3.1).

## 3. The description

3.1 This section is the one rule set of the description of a pull request.
The author writes to it, and each review reads by it.
The description tells what the diff changes against the base branch, and why.
It names each adjacent issue (CLAUDE.md §1.2), and it ends with a `## Review` section.
It names each check that the author did not do only under `Not verified` in that section.
Each sentence of the description, the `## Review` section included, is true of the final diff.
When a sentence says that a check ran, that check ran on the code of the final diff.

The section has the parts of the table, in this order.
Fixed, Decided, and Not verified are necessary parts.
Rejected and Look again are optional parts.
Each part is one list item that starts with its label and a colon.
A necessary part with no item holds the word "None".
An optional part with no item is not in the section, and its absence tells that it has no item.
A part with one item, or with "None", keeps it on the same line.
Use the words and the punctuation between the fields in this example.
Replace each field in angle brackets with its value.
Use the same form for each item of a part.
A part with two or more items puts each item on its own line, in a nested list:

```md
## Review

- Fixed:
  - <finding> in `<file>`. Reach: <places searched, or an area for a wider look>.
  - <finding> in `<file>`. Reach: <places searched>.
- Rejected: <finding>, because <reason>.
- Decided: <choice>, not <option not taken>, because <reason>.
- Look again: <area or risk>, because <reason>.
- Not verified: <check>, because <reason>.
```

| Part | Each item gives |
|---|---|
| Fixed | The finding and the file of the fix. Then the reach of the cause (CLAUDE.md §1.4): the places that you searched, or an area for a wider look. |
| Rejected | The finding and the reason under CLAUDE.md §1.5. |
| Decided | A choice that the task left open and that the author made, when the rule below the table asks for an item. Then the option that the author did not take, and the reason. |
| Look again | An area or a risk that needs a second view, and the reason. |
| Not verified | A check that the author did not do and that the CI of the pull request does not do (CLAUDE.md §1.6). Examples are a browser check, an input that the author could not make, and a hunk that no test kills (`workflow` §1.1). |

A choice of the diff is a new or changed constant, default, fallback, limit, cache life, order, or behavior that the task did not give.
The default of a public prop, a fallback, and a behavior always need a Decided item.
Each other choice needs an item only when no comment at its code gives the reason.
A comment that tells only what the value is does not give its reason.
Prefer the comment, because it stays with the code after the merge.

This form is the one source of the section.
Other files point to it and do not restate it.

3.2 A review reads the `## Review` section only after it has its own findings, so the claims of the author do not steer it.
Then it uses the section to extend its review.
It checks each fix, and it reads each area that a Fixed or a Look again item names.
It does each Not verified check that its tools permit.
It does not run a test, a gate, a build, or another check of the CI.
It does not report that it did not run one, because the CI of the pull request runs these checks.
When the description has no `## Review` section, the review does not use one, and it does not report that the section is absent.
It is the same as a review of a change that no review read before.

3.3 The review reports only its own findings (§2).
It does not restate, grade, or agree with an item of the section.
When a finding concerns an item, the finding cites the item.
These are findings:

- a missing necessary part of a section that exists;
- an item that is not true;
- an item that leaves out a field of the table of §3.1, such as a Fixed item with no reach;
- a choice of the diff that needs a Decided item (§3.1) and has none, with all such choices in one finding;
- a skip of the `review` skill for a change that has behavior (`workflow` §5.2).

These are not findings:

- a missing section (§3.2);
- a missing optional part (§3.1);
- the layout of the section, such as its labels, its list form, and its order;
- an item that the part does not need, such as a Not verified check that CI also does.

When a finding matches a Rejected or a Decided item, report it only when the reason of the item is not correct.
That finding tells why the reason is not correct.
