# Workflow: CI

Load this part when a CI job of the pull request fails, when the `Claude review` workflow posts a finding, or when the `Seed` workflow posts a comment.

## 1. A failed job

1.1 Give the run id and the number of the pull request to the [`triage`](../../agents/triage.md) agent.
It gives the class, the cause, and the next step of each failed job.

1.2 When a CI job fails for a cause that is not in the change, re-run the job one time.
Examples are a runner or network error, and a test that the change does not reach.

1.3 To re-run a job, send a `rerun-failed` repository dispatch with the number of the pull request.
Your token cannot re-run a job, and the `Re-run failed jobs` workflow re-runs it.
The dispatch also re-runs a run that ended in `startup_failure` with no job.
[`rerun-failed.yml`](../../../.github/workflows/rerun-failed.yml) gives the command.

1.4 A second failure of the same job is a real failure.
A failure in a test that the change reaches is real until you find its cause.

1.5 Report each flake, so that it gets a fix of its own ([CONVENTIONS.md](../../../CONVENTIONS.md) §10.11).

## 2. A finding of the Claude review workflow

2.1 When you accept a finding, reply with the reason that the [`review`](../review/SKILL.md) skill did not find it.

2.2 When no rule of [`rules.md`](../review/rules.md) covers the finding, propose a rule.
When a rule covers it, name the step of the `review` skill or of the [`reviewer`](../../agents/reviewer.md) agent that missed it, or tell that no step applies the rule.
When an earlier pull request had the same miss, propose a change to that step, or a new step.

2.3 Fix each finding that you accept, also a Nit, and push the fix at once.
Then resolve its thread.
Do not keep a fix for a later push, because there can be no later push.

## 3. A comment of the Seed workflow

3.1 The `Seed` workflow ([`seed.yml`](../../../.github/workflows/seed.yml)) runs the direct tests, and runs each edit that survives them again with the direct browser tests (`prove` §4.4).
A browser test that reaches the unit through two consumers is not a direct test, so give it with `--tests` when it applies.
The comment lists apart each edit with no result from the browser run.
Run these edits with `--browser direct` before you sort them.

3.2 Sort the edits that still survive, and ask the person as [`SKILL.md`](SKILL.md) §1.5 says.

3.3 After you push the tests, write one comment that answers the `Seed` comment, so that the pull request keeps a record of what you did.
Give each edit that survived, by its path, its line, and its bug, with the test that now fails with it, or with the reason that it stays open.
Do not comment `@claude seed` for this record: a new run seeds new edits, and it writes over the `Seed` comment.
