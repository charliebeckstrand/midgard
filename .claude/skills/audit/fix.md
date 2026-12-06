# Audit fix hand-off

This part of the [`audit`](SKILL.md) skill gives the hand-off of each step to a fix session.

## 1. Sessions

1.1 Give each step that the reader orders to its own session: one step, one session, one pull request.
Each step is an item of [`CLAUDE.md`](../../../CLAUDE.md) §3.5: get the assent of the reader to the list of steps, and run at most five fix sessions at a time.
Never hand over a step whose gate question is open.

1.2 Run in sequence two steps whose file sets share a file, in the merge order.
Steps with disjoint file sets can run in parallel, in the limit of §1.1, but push one branch at a time: two pre-push gates at once run out of memory.

## 2. Brief

The brief of a fix session holds the step id, the row ids, the mechanism entry of each row, the step entry, the settled questions, and the name of the record branch.
It tells the session to do these things:

- Find each cited line again from its symbol on the current `origin/main`.
  When the defect is gone, return with no change and say which change removed it.

- Check the open pull requests.
  When one touches a file of the step, return with no change and name it.

- Write a test that fails on its assertion before the change, not on an import or a crash ([`workflow`](../workflow/SKILL.md) §1.1).
  When [`CONVENTIONS.md`](../../../CONVENTIONS.md) §10.3 bars a test of the machinery under the defect, test the seam that the step names.
  When no seam exists, give the reason in the pull request.

- Make the change that the step states, and no more.
  Treat the mechanism entry and the settled questions as fixed.
  When the fix shows that the entry is wrong, return with no change and say what is wrong.

- Leave the record alone.
  Return each defect seen on the way as a lead.

## 3. Leads

Add each lead that a fix session returns under `Surfaced, not judged` on the record branch, with the source `fix session`.
The work folder of the audit can be gone by then, so edit the record, not `plan.json`.

## 4. Status

4.1 Check each fix pull request with `gh api repos/charliebeckstrand/midgard/pulls/<number>`.
When its `merged` field is `true`, set `✅ RESOLVED` on each row that it closes, on the record branch.
When the reader declines a row, set `✖ DROPPED` with the reason.

4.2 When each row is resolved or dropped, ask the reader to delete the record branch ([`CONVENTIONS.md`](../../../CONVENTIONS.md) §12.4, [`CLAUDE.md`](../../../CLAUDE.md) §1.3).
