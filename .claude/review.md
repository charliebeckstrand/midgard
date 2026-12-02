# Review

This file is the one rule set of a review of a change.
The review before a pull request opens (CLAUDE.md §3.10) and the `Claude review` workflow both use it.
The workflow restores `.claude/` from the base branch, so a pull request cannot change the rules of its own review.

## 1. Inputs

1.1 Read CLAUDE.md and STE.md.

1.2 CONVENTIONS.md is an index of rule files in `.claude/rules/conventions/`, each with the paths that it covers.
Read each rule file whose paths match a file that the diff changes.

1.3 Read the README.md of each package or app that the diff touches.

1.4 Read the diff against the base branch, the title, and the description.
Read a changed file in full when the diff alone does not show the effect of a change.

## 2. Findings

2.1 Report only a defect that you can name:

- a bug, a wrong result, or an edge case that fails;
- a security problem;
- a regression;
- a changed behavior with no test that fails without the change (CLAUDE.md §3.4);
- a break of a rule in CLAUDE.md, STE.md, or a rule file of 1.2;
- a title or a description that does not agree with the diff.

2.2 Give each finding the concrete input or state that fails.

2.3 Do not report what Biome, the type check, or Knip catches.
Do not restate the diff, and do not praise.

2.4 Challenge each finding before you report it (CLAUDE.md §1.5).
Drop a finding that is only a different way to write the same code.
Also drop a finding that you cannot support from the code.

## 3. The review section of the description

3.1 The description of a pull request ends with a `## Review` section.
The author writes it after the review of CLAUDE.md §3.10.
It lists each finding that the author rejected, with the reason under CLAUDE.md §1.5.
It also lists each risk that the author checked and wants a second view of, with the check.
A finding that the author fixed is not in the section, because the diff shows the fix.
When the section has no item, it holds one line that says so.

3.2 The workflow reads the `## Review` section only after it has its own findings, so the claims of the author do not steer its review.
Then it answers each item of the section.
It agrees with the item, or it posts a finding that gives the failing input.
