# Workflow: CI

Load this part when a CI job of the pull request fails, or when the `Claude review` workflow posts a finding.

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

2.3 Fix each finding that you accept, also a Nit, and push the fix at once.
Then resolve its thread.
Do not keep a fix for a later push, because there can be no later push.
