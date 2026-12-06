---
name: assess
description: Read one area and propose at most five small fixes for each pass, each with its proof. Changes no file in the repository.
argument-hint: <area, such as packages/ui/src/components/tabs> [focus, such as keyboard]
---

# Assess

Read one area of the code and propose a few small fixes, each with its proof.
The skill changes no file in the repository, and the reader picks the proposals to fix.
For a deep audit with blind verification, use the [`audit`](../audit/SKILL.md) skill.

The method of a pass is in the [`assessor`](../../agents/assessor.md) agent file, §3.
The report form, the merge, and the recommendation are in [`report.md`](report.md).

## 1. Terms

| Term | Meaning |
| --- | --- |
| Area | The files that the reader names in `$ARGUMENTS`. |
| Unit | One component, module, or hook, as the [`audit`](../audit/SKILL.md) skill §1 defines it, with the files that its package part adds, such as the recipe files and the docs page folder of a `ui` unit ([`ui.md`](../audit/ui.md) §1). |
| Source file | A file of the area that is not a test, a benchmark, or a fixture. The files of a docs page folder are source files. |
| Reach | Where a defect runs: `shipped`, `test-only`, or `none` ([`rubric`](../rubric/SKILL.md) §3), against the consumer roots of the package part of the `audit` skill, such as [`ui.md`](../audit/ui.md) §4. |
| Pass | One read of 20 source files or fewer. A small area is one pass, and §2 cuts a large area into passes. |
| Focus | An optional limit on the defects that the skill looks for, such as `keyboard`, `edge cases`, or `naming`. |
| Proposal | A defect that meets each condition of `assessor.md` §3.7. |
| Suspect | A possible defect that does not meet each condition of `assessor.md` §3.7. |
| Lead | A defect in a file outside the pass. A lead is not a proposal of the pass. |
| Reader | The person who runs the skill and picks the proposals. |

## 2. Frame

2.1 Take the area from the first word of `$ARGUMENTS`: a path, or the name of a unit.
Take the focus from the remaining words.

2.2 Find the path of a unit name with a search.
When no path matches the area, ask the reader one question.
Do not ask a question for another reason.

2.3 List the source files of the area, with their line counts (`wc -l`).
When the area is a unit or the folder of one unit, list the whole unit (§1).

2.4 When the area holds 20 source files or fewer, it is one pass.
Do the pass yourself: follow §3 of `assessor.md`, and write the report in the form of [`report.md`](report.md) §1.
Start no agent.

2.5 When the area holds more than 20 source files, cut it into passes.
Put files that share one theme in the same pass, and put each source file in exactly one pass.

2.6 Tell the reader the list of passes before the first pass starts.
Do not wait for an answer.

2.7 Run each pass as an `assessor` call, one pass at a time.
Passes in sequence are not a fan-out under [`CLAUDE.md`](../../../CLAUDE.md) §3.4, so they need no assent.
Run passes in parallel only when the reader tells you to.
When the Agent tool does not list the type, run a `general-purpose` agent on the `opus` model, and start its prompt with "Read .claude/agents/assessor.md and .claude/skills/rubric/SKILL.md, and follow them as your instructions for this task."

2.8 Give each call the pass number, its file list, the focus, the consumer roots, the declined items (`assessor.md` §2), and an output path in the scratchpad, such as `$WORK/pass-1.md`.

2.9 Compare the list of files read in each report with the file list of the pass.
Run the pass again when a file is not in the report.

2.10 When a proposal needs a browser proof, give the pages, one expected behavior for each page, and the refs to the [`attester`](../../agents/attester.md) agent.
When you cannot start an agent, follow the [`attest`](../attest/SKILL.md) skill yourself.

2.11 Merge the reports of the passes by [`report.md`](report.md) §2, and end with the recommendation of its §3.

---

**See also:** [`assessor`](../../agents/assessor.md) · [`audit`](../audit/SKILL.md) · [`rubric`](../rubric/SKILL.md) · [`CONVENTIONS.md`](../../../CONVENTIONS.md) · [`STE.md`](../../../STE.md).
