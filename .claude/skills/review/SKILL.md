---
name: review
description: Get an independent review of a branch against its base before a pull request opens. Resolve each finding and request a focused check of any new risk.
argument-hint: "[base branch, default main]"
---

# Review

Use this skill for [`workflow`](../workflow/SKILL.md) §5.
The built-in `code-review` command does not use the [review rules](rules.md).

## 1. Independent review

1.1 Fetch the base branch with `git fetch origin <base>`.
Use `main` unless the caller names another base.
Prepare the title and full description by [`rules.md`](rules.md) §3.
For an open pull request, read them with `gh pr view <number> --json title,body`.

1.2 Give one [`reviewer`](../../agents/reviewer.md) the base ref `origin/<base>`, the title and the description.
Keep your own assessment private until the reviewer returns the findings.
Use the report directly.

## 2. Resolve the findings

2.1 Check each finding against the code (CLAUDE.md §1.5).
Fix the cause wherever it occurs, or explain why you reject the finding.
Test the fixes.
Commit them.

2.2 If a material finding remains in dispute, you can ask the [`verifier`](../../agents/verifier.md) for a second opinion (§1.5 of that agent).
Give it the base ref, the title, the description and the disputed claim.
Decide from the evidence.
Tell the person about each unresolved Important finding.
Disclose its risk in the description.

2.3 Request a focused review when a fix changes behavior, adds a material risk or leaves an Important finding in doubt.
Give the reviewer the inputs of §1.2, the previous head commit and the area to check.
Apply §2.1 and §2.2 to any new findings.
Do not repeat a review of the same edits to settle a dispute.
A change to the description alone needs a check against the final diff.
