---
name: review
description: Review the branch against its base before a pull request opens, by the rules in its `rules.md`. One `reviewer` call finds, `verifier` judges each Important finding blind, and the skill ranks and reports the findings. Use it in place of the built-in `/code-review`, which reads CLAUDE.md and not these rules.
argument-hint: "[base branch, default main]"
---

# Review

This skill is the review of [`workflow`](../workflow/SKILL.md) §5.
It has three steps in each round: find, verify, and rank.
The author then fixes or rejects each finding, and runs the skill again on the new commits.
The base branch is `main`, or the branch that the argument of the skill names.
The skill takes no level and no cap.
Do not use the built-in `code-review` skill for this review, because it reads CLAUDE.md and not [`rules.md`](rules.md).

## 1. Set up

1.1 Fetch the base, and make the work folder in the git folder, so that no file of the review gets into a commit:

```sh
BASE="main" # or the branch that the argument names
git fetch origin "$BASE"
W="$(git rev-parse --git-dir)/review"
mkdir -p "$W"
```

1.2 Find the round:

- When `$W/branch` names another branch, delete `$W`, and make it again.
- When `$W/done` exists, the last review ended, and this run starts a new review.
  Move the last round file to `$W/last.json`, and delete `$W/done`, the other `round-*` and `verify-*` files, and the `sweep` and `blind` folders.
  Keep `$W/record.md`.
- The round is the count of `round-*.json` files in `$W`, plus one.
- Write the name of the branch to `$W/branch`.

1.3 Before each round, write the title on the first line of `$W/description.md` and the full body below it ([`rules.md`](rules.md) §3).
For an open pull request, read the current title and body with `gh pr view <number> --json title,body`.
Keep the local record of findings separate from the description.

## 2. Find

2.1 Run one `reviewer` agent.
Give it the base ref `origin/$BASE`, the file of §1.3, and the output path `$W/round-<n>.json`.

2.2 In round 2 or 3, also give it the `head` of the last round file and the path of that file.
In round 1 of a later review, give it the `head` and the path of `$W/last.json` in the same way.
The reviewer then reviews the new commits, and it names the earlier findings that they close.

## 3. Verify

3.1 Strip each new Important finding to a blind claim, with code.
The `strip.sh` script of the `audit` skill writes `$W/blind/R<n>.json`, and it fails on each claim that holds a line reference outside its evidence:

```sh
R="R<n>"
mkdir -p "$W/sweep"
jq --arg r "$R" '{scope: $r, claims: [.findings[] | select(.severity == "important" and .earlier == null) | {id: ($r + "-" + .id), file, symbol, trigger, wrongResult, contract, lens}]}' "$W/round-<n>.json" > "$W/sweep/$R.json"
.claude/skills/audit/scripts/strip.sh "$W" "$R"
```

When the script fails on a claim, move the line reference of that claim into its evidence in the round file, and strip again.

3.2 When the strip holds one or more claims, run one `verifier` judge call (`verifier` §3.1).
Give it:

- the path `$W/blind/R<n>.json`, and the scope id `R<n>`;
- the base ref `origin/$BASE`, and `$W/description.md`;
- the file list: `git diff --name-only origin/$BASE...HEAD`, with a line count for each file;
- the intent sources: the rule files whose paths match a changed file, the README of each package that the diff touches, and the TSDoc, the comments, and the tests of the code;
- the consumer roots: for `packages/ui`, the roots of [`ui.md`](../audit/ui.md) §4 of the `audit` skill, and for another package, the apps and the packages that import it (`rubric` §3.4);
- the digest `none`, and the output path `$W/verify-<n>.json`;
- the output shape: §2 of [`calls.md`](../audit/calls.md) of the `audit` skill, word for word.

3.3 Drop each finding that the verifier rules `REFUTED`, and keep its reason in the record (§4.3).
Keep a finding that it rules `CONFIRMED`, `NARROWED`, or `RESTATED`, with the trigger that it gives.
Keep a finding that it rules `UNLOCATED`, and mark it as not verified.

3.4 Nits skip the verify step.

## 4. Rank and report

4.1 Rank the findings, and cap the Nits, by [`rules.md`](rules.md) §2.4.

4.2 Show the author one line for each finding: its id, the severity, the kind, `path:line`, the input, and the wrong result.
Add one line for each finding that the verifier refuted, with its reason.

4.3 Keep the record in `$W/record.md`: one row for each finding of each round, with the head of the round, the id, and the status.
The status is `open`, `fixed <commit> <file> reach: <places>`, `rejected <reason>`, or `refuted <reason>`.
The reach is the places that you searched for the same cause, or an area for a wider look (CLAUDE.md §1.4).
A finding that a later round names in `closed` is `fixed`.

## 5. Act

5.1 Fix each finding, or reject it under CLAUDE.md §1.5.
Fix the cause in each place that it reaches (CLAUDE.md §1.4).
Write the file and the reach of each fix in the record when you make the change.
Write the reason of each rejection in the record.

5.2 Commit the fixes, write the file of §1.3 again, and run the skill again.
The next round reviews the new commits.

5.3 Stop when no Important finding is open, or after round 3, and write the file `$W/done`.
The last round reads the final description.
When you change the description after the last round, run the skill again.
After round 3, tell the person about each open Important finding.
Include those findings and their risks in the description before publication, even when the last round found them.
This disclosure does not start another round.
