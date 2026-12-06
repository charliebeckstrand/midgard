# Audit record

This part of the [`audit`](SKILL.md) skill gives the record.

## 1. Place

1.1 Write the record at `<record folder>/{date}-{TOPIC}-AUDIT.md`, where `{TOPIC}` names the area in capitals, such as `GRID` ([`CONVENTIONS.md`](../../../CONVENTIONS.md) §12.3).
The package part gives the record folder (SKILL.md §3.4).
Commit the record on a branch of its own and push it.
Open no pull request: the record never merges, and each fix pull request leaves it alone.

1.2 Older records are named `{date}-{TOPIC}-BUG-AUDIT.md`.
`digest.sh` finds both names.

## 2. Build

2.1 Run `node .claude/skills/audit/scripts/record.mjs write "$WORK" <record path>` after `fold` and the merge call.
It builds the record from `plan.json`, the sweeps, and the sheets, and copies each table cell from the field of its row, because a cell typed by hand drifts.
Write no verdict, severity, reach, or kind that an agent did not return: the agents judge, and you write the record.

2.2 You write only `notes.scope`, `notes.method`, `answers`, and `leads` of `plan.json` (SKILL.md §3.3).
Until you commit the record, make each change in the JSON and run the script again.
After the commit, the record branch is the one copy: settle answers (SKILL.md §7.2), leads, and statuses go into the record by hand.

## 3. Sections

The script writes these sections, in this order:

- The title, `# Audit: {area}, {date}`, and a summary: the mode, the count of scopes, files, lines, and claims, and the count of findings that stay open.

- `## Scope`: `notes.scope`, and a table with the columns `Scope`, `Theme`, `Files`, `Lines`, and `Claims`.

- `## Method`: `notes.method`, and a table with the columns `Pass`, `In`, and `Out`.
  `In` is the count of claims or findings that the pass takes, and `Out` is the count that it returns, by verdict or by result.

- `## Findings`: the counts by severity, by reach, and by kind, the legend of the `Status` cell, and a table with the columns `Row`, `File`, `Symbol`, `Verdict`, `Severity`, `Reach`, `Kind`, `Group`, and `Status`.
  The row id is the claim id.

- `## Mechanisms`: one entry for each row, with the parts `File`, `Mechanism`, `Trigger`, `Documented intent`, `Reach`, `Severity`, and `Prior art`.
  Each cited line is `path:line` plus its text, because the line numbers drift as the steps merge.
  The entry is the specification of the fix.

- `## Lens and contract lines`: in a `unit` audit only.
  One table with the columns `Lens`, `Result`, and `Guards or claims`, from the `lensLines` of the sweep.
  One table with the columns `Contract`, `Sentence`, `Result`, and `Checked, claims, or reason`, from its `ledger` and the list of `contracts.mjs`.

- `## Root-cause groups`: each group id, its cause in one sentence, and its members.

- `## Recommended resolution`: each step id, with the parts `Change`, `Rows closed`, `Files`, `Order`, `Depends on`, `Gate`, and `Test seam`.

- `## Open questions`: each question, with its axes, the recommended answer with its reason, and the answer of the reader once it is settled.

- `## Ruled out`: each refuted claim and each part that a `NARROWED` verdict drops, with the quoted guard.
  It also holds each finding that the overturn call refutes, with its reason, and each claim that no call can locate.

- `## Surfaced, not judged`: each lead, with its source: a sweeper, a verifier, the caller, a fix session, or the reader.

## 4. Values

- Severity: `high`, `medium`, or `low` (`rubric` §5).

- Reach: `shipped`, `test-only`, or `none`.

- Kind: `bug`, `correctness`, or `polish` (`rubric` §6).

- Status: `◯ OPEN`; `✅ RESOLVED ([#NNN](https://github.com/charliebeckstrand/midgard/pull/NNN))` after the fix pull request merges; or `✖ DROPPED` with the reason of the reader.
  Set a status by hand on the record branch ([`fix.md`](fix.md) §4).

## 5. Voice

The record keeps its authored voice.
STE and the cadence do not govern it ([`STE.md`](../../../STE.md)).
Write no em dash in it.
