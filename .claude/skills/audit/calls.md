# Audit calls

This part of the [`audit`](SKILL.md) skill gives each agent call: its inputs, its output path, its output shape, and the method of each call kind that the agent file does not hold.
Copy the section of a call into the prompt of the agent, word for word, after its inputs (SKILL.md §3.8).
The agent files hold the method of a sweep ([`sweeper`](../../agents/sweeper.md)) and of a judge call ([`verifier`](../../agents/verifier.md)).

## 1. sweep

Inputs: the mode; the scope id and the file list, with a line count for each file; the intent sources; in a `unit` audit, the lens ids and the numbered contract list `$WORK/contracts/<scope id>.txt`, pasted whole; in a `class` audit, the rule of the class and the candidate sites; the output path `$WORK/sweep/<scope id>.json`.

Write one JSON file at the output path, in this shape:

```json
{
  "scope": "B01",
  "coverage": { "listed": 12, "read": 12, "unopened": [] },
  "claims": [
    {
      "id": "B01-C01",
      "file": "packages/ui/src/components/tabs/tabs.tsx",
      "symbol": "Tabs",
      "trigger": "The consumer removes the selected tab while it has focus.",
      "wrongResult": "Focus moves to the document body.",
      "contract": "The quoted TSDoc sentence, test, type, ARIA pattern, or section.",
      "lens": "keyboard",
      "evidence": {
        "lines": ["packages/ui/src/components/tabs/tabs.tsx:88 the quoted text"],
        "trace": "How the trigger reaches the wrong result.",
        "severity": "medium",
        "fix": "The fix idea."
      }
    }
  ],
  "leads": [{ "path": "packages/ui/src/hooks/a11y/use-a11y-roving.ts", "note": "What you saw." }],
  "lensLines": [
    {
      "lens": "keyboard",
      "result": "holds",
      "claims": [],
      "paths": [{ "path": "Each key of the ARIA pattern", "guard": "path:line plus the whole quoted guard" }],
      "reason": ""
    }
  ],
  "ledger": ["1 kept roving handler; tabs, list, panel; each orientation and direction", "2 broken B01-C01", "3 untestable advice to the consumer"]
}
```

The fields:

- `id`: `<scope>-C<nn>`, numbered from `C01` in the order of the claims.

- `file`: a path in the list.

- `symbol`: the export, the hook, or the function.

- `lens`: the lens id of `rubric` §4 that the claim breaks, or `other`.
  In a `class` audit whose rule is not a lens, `class`.

- `evidence`: each line number, the trace, a suspected severity, and a fix idea, and nowhere else.
  The caller strips this object before the verifier sees the claim, and a line reference in another field breaks the blind pass.

- `coverage`: the count of files in the list, the count that you read, and each file that did not open.

- `leads`: one entry for each defect that you saw in a file outside the list.
  Leave the array empty when you saw none.

- `lensLines`, in a `unit` audit: one entry for each lens that the caller names.
  `broken`: list the ids of its claims under `claims`.
  `holds`: under `paths`, name each path of `rubric` §4.4 that the unit has, and quote its guard as `path:line` plus its text.
  Quote the whole guard: each argument and each option that it passes.
  A guard that holds one path does not hold the lens, and an entry with no claim and no quoted guard for each path is not a check.
  `n/a`: the unit does not meet the "Applies when" cell of the lens; give the reason under `reason`.
  Zero claims is a valid result: do not raise a claim to fill a lens.

- `ledger`, in a `unit` audit: one line for each sentence of the contract list, in its order, after you test it (`sweeper.md` §3.3).
  `<n> kept <what you checked>`: the code keeps the sentence in each state of `sweeper.md` §3.3, and through each wrapper.
  In at most 12 words for the whole line, name the mechanism that keeps it.
  Then name each element, wrapper, and state that you checked, with no code.
  That an export exists does not keep a sentence about what the export does.
  `<n> broken <claim id>`: name each claim that the sentence breaks, separated by spaces.
  `<n> untestable <reason>`: no code of the scope decides the sentence, such as advice to the consumer; give the reason in a few words.
  A style or a layout is code: read the classes of the element and of each wrapper.
  Quote no code: `coverage.mjs` fails a ledger that misses a sentence, or a `kept` line that names nothing or runs past 12 words.
  `strip.sh` keeps the ledger from the judge.

- In other modes, leave `lensLines` and `ledger` empty.

After you write the file, return one line: the output path, the count of claims, and the count of leads.

## 2. judge

Inputs: the path of the stripped claims of one or two scopes in `$WORK/blind/`; the scope ids and the file lists; the intent sources; the consumer roots; the digest; the output path `$WORK/sheets/judge-<scope ids>.json`.

Write one JSON file at the output path, in this shape:

```json
{
  "scopes": ["B01"],
  "findings": [
    {
      "id": "B01-C01",
      "verdict": "CONFIRMED",
      "mechanism": ["packages/ui/src/components/tabs/tabs.tsx:88 the quoted text"],
      "trigger": "The verified trigger, or the restated one.",
      "intent": "The source that you checked, quoted.",
      "reach": {
        "class": "shipped",
        "sites": ["apps/admin/app/(signed-in)/(dashboard)/users/page.tsx:40 the quoted text"],
        "search": "The roots and the terms that you searched."
      },
      "severity": { "level": "medium", "reason": "One sentence." },
      "kind": "bug",
      "group": "B01-G1",
      "priorArt": "NONE, with the terms that you searched.",
      "known": false,
      "overturn": null,
      "dependency": "The resolution entry beside each node_modules citation, or none."
    }
  ],
  "groups": [{ "id": "B01-G1", "cause": "One sentence.", "members": ["B01-C01"] }],
  "steps": [
    {
      "id": "B01-S1",
      "change": "The change.",
      "closes": ["B01-C01"],
      "files": ["packages/ui/src/components/tabs/tabs.tsx"],
      "order": "The position, with its reason.",
      "dependsOn": [],
      "gate": "B01-Q1, or none.",
      "seam": "The test seam, or the reason that none exists."
    }
  ],
  "questions": [
    {
      "id": "B01-Q1",
      "question": "The decision.",
      "axes": "The options, and what each changes.",
      "recommended": "The answer that you recommend, with one sentence of reason."
    }
  ],
  "ruledOut": [{ "id": "B01-C02", "guard": "path:line plus the quoted guard." }],
  "leads": [{ "path": "packages/ui/src/hooks/a11y/use-a11y-roving.ts", "note": "What you saw." }],
  "unlocated": ["B01-C03"]
}
```

The fields:

- `verdict`: `CONFIRMED`, `NARROWED`, `RESTATED`, `REFUTED`, or `UNLOCATED`.
  `NARROWED` is a claim whose mechanism holds but whose wrong result the trigger reaches only in part: confirm the part that you trace, and put the part that you do not in `ruledOut` with its quoted guard.
  `UNLOCATED` is a claim whose symbol you cannot find; the caller gives it to a locate call with its evidence.

- `severity` and `kind`: `null` when the verdict is `REFUTED` or `UNLOCATED`.
  Each other verdict takes both.

- `reach.class`: `shipped` when a consumer root other than a test root runs the trigger, `test-only` when only a test root or another test runs it, and `none` when no site runs it.
  Set `sites` to an empty array when the class is `none`.

- `overturn`: `null`.

- `files` of a step: the files of the step under the recommended answer of its gate question.
  When another answer changes the file set, the `axes` of the question name the files of that answer.

- `id` of a group, a step, or a question: the scope id, then `G`, `S`, or `Q` and a number, such as `B01-G1`.

- `group`: a group id, or `independent`.

- `ruledOut`: each refuted claim, each refuted trigger, and each part that a `NARROWED` verdict drops.

- `leads`: each defect that you saw and did not judge, such as an adjacent defect, or a seam across components that no single file shows.

After you write the file, return one line: the output path and the count of each verdict.

## 3. locate

Inputs: one claim that a judge call returned as `UNLOCATED`, with its sweep evidence attached; the file list of its scope; the intent sources; the consumer roots; the digest; the output path `$WORK/sheets/locate-<claim id>.json`.

Method: the claim carries its evidence, so the rule of `verifier.md` §2.2 on evidence does not apply.
Use the line numbers and the trace of the evidence to find the symbol.
Then judge the claim with steps 2 to 9 of `verifier.md` §3.1.
When you still cannot find the symbol, keep the verdict `UNLOCATED`, and give the places that you searched under `intent`.

Output: the shape of §2, with one finding.

## 4. overturn

Inputs: the confirmed findings at `high` and `medium`, with the sweep evidence attached; the intent sources; the consumer roots; the digest; the output path `$WORK/sheets/overturn.json`, or `overturn-<scope id>.json` when the caller splits the call by scope.

Method: read the intent sources, the surface docs of the package, such as `packages/ui/docs`, the digest, and the tests of the file of each finding.
Try to prove each finding deliberate or unreachable.
Rule `REFUTED` only when a source shows that the behavior is intended, or when the trigger cannot reach the wrong result.
A known defect is not deliberate: when a comment, a test, a pending-fix list, or an open record names the defect as one to fix, keep the verdict, quote the source under `priorArt`, and set `known` to `true`.
You can lower a severity.

Output: `{ "findings": [...] }`, each finding with `id`, `overturn` (`{ "result": "KEPT", "reason": "One sentence." }`, with the result `KEPT`, `REFUTED`, or `LOWERED`), `severity` (the shape of §2), `priorArt`, and `known`.
Return one line: the output path and the count of each result.

## 5. merge

Inputs: `$WORK/sheets/folded.json`, which `record.mjs fold` writes after the overturn; the output path `$WORK/sheets/merge.json`.

Method: merge two groups when they have the same root cause, so that one change fixes both.
A shared file and symbol is a reason to compare two groups, not a reason to merge them.
Order the steps across all the sheets, and compute the file set of each step again.
Number the merged groups `M1`, `M2`, and so on, the steps `S1`, `S2`, and so on, and the questions `Q1`, `Q2`, and so on.
Change no verdict, no severity, no reach, and no kind.

Output: `{ "groups": [...], "steps": [...], "questions": [...], "findings": [{ "id": "B01-C01", "group": "M1" }], "leads": [...] }`, with the shapes of §2.
Return one line: the output path and the counts of groups, steps, and questions.

## 6. settle

Inputs: the answers of the reader, word for word; the questions that they settle; the steps that the questions gate; the output path `$WORK/sheets/settle.json`.

Method: derive again only the steps that an answer changes.
Do not open a settled question again.

Output: `{ "steps": [...] }`, with the step shape of §2.
Return one line: the output path and the count of steps.
