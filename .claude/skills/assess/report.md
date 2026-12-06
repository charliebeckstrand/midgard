# Assess report

This part of the [`assess`](SKILL.md) skill gives the report of a pass, the merge of the passes, and the recommendation.

## 1. Report of a pass

1.1 Write the report of a pass in this order: the proposals, "Also proved", "Kept", "Larger patterns", "Suspects", "Leads", and "Files read".

1.2 Write each proposal in this form:

```md
### {n}. {kind}: {title of six words or fewer}

Code: `{path}:{line}` `{text of the line}`
Rule: {source of the rule}: "{text of the rule}"
Effect: {the wrong result that the user meets, the contract and what the code does, or the cost of the current pattern}
Fix: {the smallest change}
Against: {the strongest case for the current code, and why the proposal wins}
Reach: {shipped, test-only, or none}
Proof: {read, test, or browser}
```

1.3 Write each line of "Also proved" as the kind, the `path:line`, and the defect.

1.4 Write each line of "Kept" as the `path:line`, the change, and the reason that the current code wins.

1.5 Write each suspect in one line: the possible defect, its `path:line`, and the fact that proves or refutes it.

1.6 Write each lead in one line: the `path:line` and the defect.

1.7 List each file that you read under "Files read".

## 2. Merge

2.1 This section applies only to an area of more than one pass.
Give the reader one merged report in the form of §1.

2.2 Number the proposals across the passes by kind: `B1` and up for each `bug`, `C1` and up for each `correctness`, `D1` and up for each `design`, and `P1` and up for each `polish`.

2.3 Join two proposals that quote the same line, or that share a cause, into one proposal.

2.4 Judge each lead against `assessor.md` §3.7 when its file is in the area.
Each other lead stays a lead.

2.5 Open the quoted line of each `bug`, and make sure that the code agrees with the proposal.
When it does not agree, make the proposal a suspect.

2.6 The limit of five proposals applies to each pass, not to the merged report.
Keep each line of "Also proved" under "Also proved".

## 3. Recommend

3.1 End the report with your recommendation: the proposals to fix, in order.
Put fixes that change the same file in the same pull request.

3.2 The reader picks the proposals to fix.
Each fix is a normal pull request.
Each `bug` fix comes with a test that fails before the fix.
