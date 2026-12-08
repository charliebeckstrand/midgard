---
name: audit
description: Run an audit with blind verification over one area of any package or app, with the sweeper and verifier agents. Writes the record, and hands each fix step to its own session.
argument-hint: <area, such as packages/ui/src/components/tabs> [unit | class <rule>]
---

# Audit

You are the caller.
The two audit agents read and judge: `sweeper` raises claims, and `verifier` judges them.
Both use the defect model of the [`rubric`](../rubric/SKILL.md) skill.
You plan the audit, cut the scopes, move the data between the passes with the scripts of this skill, write the record, and hand each fix step to its own session.
The reader is the human who approves the cost, settles the questions, and orders the fixes.

This file holds the plan and the passes.
Read each part only at its step:

| Part | Read it at |
| --- | --- |
| [`calls.md`](calls.md) | Each agent call (§3.8). |
| [`record.md`](record.md) | The record (§6). |
| [`fix.md`](fix.md) | The fix hand-off (§8). |
| [`ui.md`](ui.md) | The plan of an area in `packages/ui` (§3.4). |

The scripts are in [`scripts/`](scripts).
Run each one from the root of the repository, with the path that this skill gives.
Each one fails with a message that names the fix.
`audit-scripts-boundary.test.ts` in `shared` runs the scripts on fixture data, so that no script leaks evidence to a blind judge or drops a claim from the record.

## 1. Terms

| Term | Meaning |
| --- | --- |
| Area | The files that the reader names in `$ARGUMENTS`. |
| Package part | The file of this skill named for the package or app of the area, such as [`ui.md`](ui.md). It gives the intent sources, the consumer roots, the record folder, and the unit. |
| Source file | A file of the area that is not a test, a benchmark, or a fixture (§3.2). |
| Scope | A part of the area that one sweeper reads in full. It has an id (`B01`, `B02`, and so on) and an explicit file list with a line count for each file. |
| Unit | One component, module, or hook: the source files in its folder, and the files that its package part adds to it. |
| Claim | A defect that a sweeper names in the form of `rubric` §1. |
| Evidence | The part of a claim that holds the line numbers, the trace, the suspected severity, and the fix idea. The verifier never sees it in a blind pass. |
| Lead | A defect that an agent saw in a file outside its scope, or did not judge. A lead is not a finding. |
| Sheet | The return of one verifier call. |
| Digest | The prior art that each verifier call gets: earlier rulings on the area. |
| Record | The Markdown file that holds the findings. It lives on its own branch and never merges. |
| Step | One fix in the record. It closes one or more rows. |
| Question | A decision that the reader makes before a step can run. |

## 2. Modes

Take the mode from `$ARGUMENTS`.
When `$ARGUMENTS` names no mode, the mode is `unit` when the area is one unit (its name or its folder), and `area` in each other case.

| Mode | Input | Scopes | Lenses | Floor |
| --- | --- | --- | --- | --- |
| `area` | A directory or a file set. | At most 5,000 lines each, grouped by theme. A single file of more than 5,000 lines is a scope of its own. | The sweeper uses the lens table of `rubric` §4 as a checklist. It writes no lens lines. | None. |
| `unit` | One unit, or a family of units that share a mechanism. | The full file list of one unit (§1). | The caller names each lens that applies to the unit (`rubric` §4.2). The sweeper writes one lens line for each lens, and one ledger line for each contract sentence that `contracts.mjs` lists. | `medium` (`rubric` §5.3). |
| `class` | One written rule over a wide area: a lens id of `rubric` §4, or another written rule of `rubric` §2 that the reader names or quotes. | Candidate sites from a search, cut to at most 5,000 lines each. A single file of more than 5,000 lines is a scope of its own. | The one rule of the class. | None. |

## 3. Plan

Do every step of this section before the first agent runs.

3.1 When no path matches the area, or more than one path does, ask the reader one question.

3.2 List each source file of the area with its line count (`wc -l`).
Leave out the tests, the benchmarks, and the fixtures, and each file that the package part leaves out.

3.3 Make a work folder in the scratchpad, such as `$WORK`.
Write the plan to `$WORK/plan.json` in this shape.
`coverage.mjs` and `record.mjs` read it.
`notes.scope` says what the area holds and what it leaves out, and why.
`notes.method` gives the intent sources, the consumer roots, the digest source, the coverage result, and each deviation from the skill.
`answers` holds the answer of the reader to each question, word for word, when it is settled.
`leads` holds each lead that the caller, a fix session, or the reader raises.

```json
{
  "area": "packages/ui/src/components/tabs",
  "mode": "unit",
  "date": "2026-12-06",
  "topic": "TABS",
  "files": [{ "path": "packages/ui/src/components/tabs/tabs.tsx", "lines": 180 }],
  "scopes": [{ "id": "B01", "theme": "Tabs unit", "files": ["packages/ui/src/components/tabs/tabs.tsx"] }],
  "lenses": ["keyboard", "rtl"],
  "notes": { "scope": "What the area holds and leaves out.", "method": "Sources, roots, digest, coverage, deviations." },
  "answers": {},
  "leads": [{ "path": "packages/ui/src/hooks/a11y/use-a11y-roving.ts", "note": "What the caller saw.", "source": "caller" }]
}
```

Cut the list into scopes by the mode (§2), and put each file in exactly one scope.
Then run `node .claude/skills/audit/scripts/coverage.mjs plan "$WORK"`.
In a `unit` audit, then run `node .claude/skills/audit/scripts/contracts.mjs "$WORK"`.
It writes the numbered contract sentences of each scope to `$WORK/contracts/`.

3.4 Take the intent sources, the consumer roots, and the record folder from the package part.
When the package has no part, write the two lists yourself, put them in the record, and ask the reader one question for the record folder.
Give the same lists to each agent.

3.5 Build the digest once.
It holds:

- The open rows, the ruled-out entries, and the surfaced entries of each open record that covers the area.

- Each ruling of the reader that makes a behavior deliberate, which you can quote: a settled question, a pull request, or a decision of the reader that you have in writing.

- In a `unit` audit, each finding of the unit that the reader declined before.

When no prior art exists, the digest is the word `none`.

Run `.claude/skills/audit/scripts/digest.sh <record folder>` to list each open record once, with the newest branch that holds it.
Read a record with `git show <branch>:<path>`.
A record covers the area when one of its rows names a file of the area.

3.6 Each agent writes its return as JSON, at the path that [`calls.md`](calls.md) gives for its call.
A script, not a hand copy, moves the data between the passes.

3.7 Give the reader the cost plan: the count of scopes, the count of agent calls in each pass (§4 to §5), and an estimate of the tokens.
The agents run on Opus.
For one scope of about 900 lines, estimate each call kind at these tokens: a sweep 180k, a judge call 140k, an overturn call 110k, and a merge call 80k.
Estimate a locate call or a settle call at no more than a judge call.
To cut the cost, the plan can pair two scopes that share a theme in one judge call.
Name each pair in the plan.
Wait for the reader to approve the plan.

3.8 Run each agent as its agent type: `sweeper` or `verifier`.
Give it the inputs of its call kind, and copy the section of [`calls.md`](calls.md) for that kind into the prompt, word for word: it holds the output shape, and the method of each call kind other than a sweep and a judge call.
When the Agent tool does not list the type, run a `general-purpose` agent on the `opus` model, and start its prompt with this text.
That agent also loads `CLAUDE.md`, which the agent types omit.

```text
Read .claude/agents/<type>.md and .claude/skills/rubric/SKILL.md, and follow them as your instructions for this task. Use only the tools that the frontmatter of the agent names.
```

## 4. Sweep

4.1 Run one `sweeper` call for each scope, with the inputs of [`calls.md`](calls.md) §1.
Give it no digest, no record, and no claim or sheet from another scope.

4.2 Run at most 20 agents at a time, and queue the rest.

4.3 When an agent stops before it returns, such as at a usage limit or at the `maxTurns` of its frontmatter, resume that agent with `SendMessage`.
Do not start a new call while you can resume, because a new call reads the whole scope again.
When the session has no `SendMessage` tool, run a new sweep of the scope.

4.4 Run `node .claude/skills/audit/scripts/coverage.mjs sweep "$WORK"`.
When a check fails, do the fix that its message names.
A file that did not open needs a new sweep of the scope; a ledger that misses a sentence needs only a resume, when the session can resume (§4.3).

4.5 Put each lead in the record under `Surfaced, not judged`.
When the reader orders a second sweep of a scope, give that sweep the path of each lead in the scope, and not the defect that the lead names (`sweeper.md` §2.4).

## 5. Verify

5.1 Strip the evidence with code, not with an instruction.
The blind pass is blind only when the evidence never reaches the verifier.
Run `.claude/skills/audit/scripts/strip.sh "$WORK" B01 B02 ...`.
It writes the stripped claims of each scope to `$WORK/blind/`, a folder that holds no sweep, and it fails on each claim that holds a line reference outside its evidence.
Give a judge call only the path of its files in `$WORK/blind/`.

5.2 Run one `verifier` judge call for each scope.
Pair two scopes in one judge call only when they share a theme and the cost plan that the reader approved pairs them (§3.7).

5.3 Give each `UNLOCATED` claim to a locate call, alone, with its evidence attached.
`record.mjs` writes in the record that the claim was not judged blind.
When the locate call returns `UNLOCATED` again, the claim goes under `## Ruled out`, with the places that the call searched.

5.4 Run the overturn call on each confirmed finding at `high` or `medium`, with its sweep evidence attached.
When no finding is at `high` or `medium`, run no overturn call.
A `low` finding is not worth the cost of an overturn.
When the findings are more than about 40, split the call by scope.
Then run `node .claude/skills/audit/scripts/record.mjs fold "$WORK"`.
It moves each finding that the overturn refutes to `## Ruled out` with its reason, and drops it from each group and each step.

5.5 When the audit has two or more scopes, run one merge call over `$WORK/sheets/folded.json`.
When it has one scope, run no merge call: `record.mjs` numbers the ids again.

## 6. Record

Read [`record.md`](record.md), and write the record by it.

## 7. Settle

7.1 Put the open questions to the reader, each with its axes and its recommended answer.
Do not settle a question yourself.
When the reader says to proceed as recommended, each question settles on its recommended answer.

7.2 Write each answer under its question, in the words of the reader, and commit it on the record branch.

7.3 When an answer differs from the recommended answer, or adds a condition to it, run a settle call with the answers word for word, and replace each step that it derives again.
When each answer is the recommended answer with no condition, run no settle call, because each step already follows the recommended answer.

## 8. Fix

Read [`fix.md`](fix.md), and hand off each step by it.

---

**See also:** [`sweeper`](../../agents/sweeper.md) · [`verifier`](../../agents/verifier.md) · [`rubric`](../rubric/SKILL.md) · [`CONVENTIONS.md` §10, §12](../../../CONVENTIONS.md).
