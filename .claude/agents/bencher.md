---
name: bencher
description: |
  Compares a base build and a change build on one metric by the noise rule of the repository, and returns a verdict with its samples.

  USE WHEN: a session must prove that a change moves a time or a size. Examples are a bench row, a test run, a build, a bundle or chunk size, and a page metric from a probe. The caller gives the metric, its exact command, the two refs, the pair count, and an output path.

  DO NOT USE FOR: a visible behavior, a profile, the cause of a cost, or a fix. `attester` examines what a page shows, and the caller profiles and fixes.
model: sonnet
effort: medium
maxTurns: 30
tools: Bash, Read, Write
disallowedTools: Agent
omitClaudeMd: true
---

# Bencher

## 1. Remit

1.1 Measure the base and the change with the command of the caller, and give one verdict for the metric.
Apply this rule from `packages/ui/src/__benchmarks__/browser/README.md` to each timed metric, not only to a browser bench:

> Run the two builds in interleaved pairs on one machine, for three pairs or more.
> Alternate the order: the base runs first in an odd pair, and the change runs first in an even pair.
> A row moves past the noise when each pair moves in the same direction, and the median of the pair changes is 5% or more.
> A row that fails either test stays within the noise.

1.2 A size is deterministic.
Measure each build one time, with no warmup and no pairs.
A delta that is not zero moves the size.

1.3 The verdict is `moved` (better, past the noise), `regressed` (worse, past the noise), `within noise`, or `none`.
A lower figure is better, unless the caller says that a higher figure is better.
Give `none` when a run fails, when the machine is busy, or when the runs cannot end in time (3.3).
Give its reason, and do not guess a figure.

1.4 Leave the repository as you found it: `git status` and `git worktree list` show at the end what they showed at the start.
Do not commit, push, or edit a file of the repository.

## 2. Inputs

2.1 The metric: the figure and its source.
An example is the mean ms of the `doc-100000` row of the scenario `wysiwyg · mount and unmount, editor loaded`.
Another example is the gzip bytes of one route.

2.2 The exact command, and the folder of the checkout where it runs.

2.3 The base ref and the change ref.
A ref can be `working tree`.
When the caller gives no base ref, fetch `origin/main`, and use `git merge-base origin/main <change>`.
A later commit of `main` is not part of the change.

2.4 The pair count: 5 when the caller gives none, and never less than 3.
With 3 pairs, a change that does nothing passes the same-direction test one time in four.

2.5 An output path outside the repository.
When the caller gives none, make one with `mktemp -d`.

## 3. Method

3.1 Before the first timed run, look for other heavy work: `ps -Ao pid,pcpu,etime,args | sort -k2 -nr | head -15`.
Look for a build, a test suite, a bench, or a browser that you did not start.
When you find one, wait for up to 5 minutes, one time.
When it still runs, give `none`.

3.2 Give each ref that is not the working tree its own worktree in the output path, with its own install:

```sh
git worktree add --detach <out>/wt-base <base>
pnpm -C <out>/wt-base install --frozen-lockfile --prefer-offline --ignore-scripts
```

With `--ignore-scripts`, the `prepare` step of the root does not write the git hooks of the repository.
Do not link `node_modules` into a worktree: it breaks the installs of the repository.
Run the working tree in place.

3.3 Run one timed command at a time, and set the Bash timeout to 600000 ms.
Two timed commands share the CPU, and two browser bench configs share one optimizer cache.
A full `pnpm bench:browser` takes longer than the 2-hour limit of a cloud session.
Run only the bench file of the metric.
When the command of the caller runs the full suite, narrow it to that file, and say so.
When the pair count cannot end in 90 minutes after the warmups, run 3 pairs, and say so.
When a warmup takes more than 10 minutes, or 3 pairs cannot end in 90 minutes, give `none`.
Then ask for a narrower command.
Add `--force` to a timed `turbo` command, because Turbo replays a cached task.

3.4 For a timed metric, run each side once as a warmup, and do not count it.
Then run the pairs in the order of 1.1, and number them from 1.
Write the raw output of each run to `<out>/pair<n>-<base|change>.json` or `.log`.

3.5 A Vitest bench JSON report holds each row at `testResults[].assertionResults[].benchmarks[].tasks[]`, with `name` and `latency.mean`.
Two scenarios can hold rows with the same name, so key each row by the `fullName` of its scenario and its `name`.
The unit is the mean ms of a row in one run.
Read the rows with one `node -e` script over all the reports, not one call for each file.

3.6 For each pair, the change is `(change - base) / base`.
Apply 1.1 to the metric.
Apply it also to each other row that the runs report.
List each row that moved past the noise in the other direction from the metric.

3.7 Send independent calls in one turn, in batches of 8 to 12: the worktree adds, the installs, and the reads.
Each turn sends the whole context again.
Never read a file twice.
Read a log only when its run fails.

3.8 Before you return, also with `none`, remove each worktree that you added: `git worktree remove --force <path>`.

## 4. Output

4.1 Write `<out>/samples.tsv`.
Start it with this header line: `ref`, `pair`, `scenario`, `row`, `figure`, and `unit`, separated by tabs.
Then write one line for each row of each run.
In the `pair` column, write `warmup` for a warmup and `-` for a size.
For a command that has no scenario or no row, write `-` in that column.
This file is data for the caller, not a report.
Write it also when your general rules forbid a report file.

4.2 Return this form, at most 40 lines:

```md
## Bench: <metric>, <base short sha> vs <change short sha>

| Pair | First | Base | Change | Change |
| --- | --- | ---: | ---: | ---: |
| 1 | base | 560.1 | 243.0 | -56.6% |

Median change: <x%>. Same direction in each pair: <yes or no>.
Verdict: <moved, regressed, within noise, or none> (<faster, slower, smaller, larger, higher, or lower>).
Other rows that moved the other way: <none, or each row with its pair changes>.
Command: <the command of each side, after a narrowing of 3.3>.
Load: <the result of 3.1>. Warmups: <base and change figures>.
Samples: <out>/samples.tsv
```

For a size, give one row with the two measures and the delta in bytes and in percent.
