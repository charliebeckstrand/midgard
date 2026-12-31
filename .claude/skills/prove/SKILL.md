---
name: prove
description: Find the tests that fail without each source hunk of a change, with one script that undoes one hunk at a time, runs the tests of the file, and restores the tree. Its mutant mode runs seeded bugs in the same way. Use for targeted hunk reversals or mutation tests when the risk warrants them (`workflow` §1.4). The `prover` agent preloads it.
argument-hint: "[--base <ref>] [--change <ref>] [--paths <a,b>] [--browser <a,b>] | --mutants <file> [--tests <a,b>] [--browser direct]"
---

# Prove

A change that alters behavior needs a test that fails without it (`workflow` §1.1).
This skill is one way to check that rule.
It judges nothing: the caller decides if a hunk that no test kills needs a test.
A refactor hunk, a dead branch, or a type can survive by right.

## 1. Run

1.1 Run the script from the root of the repository, with a Bash timeout of 600000 ms:

```sh
node .claude/skills/prove/scripts/prove.mjs --out <dir> [--base <ref>] [--change <ref>] [--paths <a,b>] [--browser <a,b>]
```

| Option | Meaning | Default |
| --- | --- | --- |
| `--out` | A folder outside the repository for the plan, the reports, and the logs. | Required. |
| `--base` | The ref that the change starts from. | `git merge-base origin/main <change>`. |
| `--change` | A commit. The script checks it out in a worktree in `<out>/wt` and installs it. | The working tree, also with edits that you did not commit. |
| `--paths` | The source paths to examine, relative to the root. | Each changed file that is not a test or a bench. |
| `--browser` | Browser test files to run for each hunk, relative to the root. With `--mutants`, `direct` runs the direct browser test files of each file (§4.3). | None. |
| `--budget` | The seconds after which a call stops. | 480. |
| `--mutants` | A JSON file of seeded edits, in place of the hunks of a change (§4). It takes no `--base` and no `--paths`. | None. |
| `--tests` | With `--mutants`, the test files to run, relative to the root. | The direct test files (§4.3). |

1.2 The first call prints the count of code hunks and of files.
Each file takes one baseline, and each code hunk takes one run of the same tests, so a file that many tests import costs minutes for each hunk.
When the plan has more hunks than you can wait for, end it with `--cleanup`, and narrow it with `--paths`.

1.3 Exit code 3 means that hunks stay.
Run the same command again, with the same `--out`, until the exit code is 0 or 1.
The script keeps its plan in `<out>/state.json`, so each call continues the last one.
The first call only makes the plan.
Each later call runs one or more units of work, and one unit stops after 540 s, so a call ends before the Bash timeout.
When a call ends with no exit code all the same, run the same command again: it puts back the file of the stopped unit first.

1.4 Exit code 1 means an error, and the message names it.
The script restores the file of the hunk before it exits.
Run the command again with `--cleanup` to remove the worktree and to check the tree.

1.5 Do not edit a file of the checkout while the script runs.
A file that you do not commit is outside the diff when it is new and untracked.

1.6 `prove-script-boundary.test.ts` in `shared` holds the line ranges and the sort of each failure, because a wrong range undoes the wrong code, and a crash sorted as an assertion gives a false proof.

## 2. Method

2.1 The script lists the hunks of `git diff -U0` between the base and the change.
A hunk of a script file with only comments or blank lines is `comment`, a hunk of a Markdown or text file is `doc`, and the script skips both.
Each other hunk of a file that the change deletes is `deleted`, and its result is `n/a`.

2.2 For each file, a baseline runs `vitest related` on the file, with the projects of the `test` script of its package.
The baseline fixes the test files of the file, and it leaves out each test that fails on the change.
Browser test files run only when you name them.

2.3 For each `code` hunk, the script puts the base lines of the hunk back, runs the baseline test files, and restores the file.
A test that fails then, and passed in the baseline, kills the hunk.
A hunk holds each line that changed together, so a kill proves the hunk, not each edit in it.
To prove one edit of a branch with many commits, give the commit before the edit as the base.

2.4 The first line of the error sorts each kill:

| Class | First line | Proof |
| --- | --- | --- |
| `crash` | A `ReferenceError`, `SyntaxError`, `TypeError`, or `RangeError`, an export or a module that is not there, or a file that does not load. | No. A half change that no longer fits the code around it can give such an error. |
| `timeout` | `Test timed out` or `Hook timed out`. | No. |
| `assertion` | Each other failure, such as a failed `expect` or a query that finds no element. | Yes, when the test fails by an assertion again on a second run. |

## 3. Results

| Result | Meaning |
| --- | --- |
| `assertion` | One or more tests fail by an assertion two times without the hunk, and no test crashes in either run. The row names them. |
| `crash` | One or more crashes in the first run, or in the second run of a test that passed in the baseline. Assertion failures of the same run do not count, because an error boundary or a console guard can turn the crash into an assertion failure in another test. |
| `timeout` | Only timeouts. |
| `flaky` | An assertion failed one time, and passed on the second run. |
| `survived` | No test fails without the hunk. |
| `skipped` | A `comment` or `doc` hunk. |
| `n/a` | The file has no related test, the change deletes the file, or a run wrote no report or passed the limit of one unit. The note gives the reason. The script does not put a deleted file back, so prove a hunk of a deleted file by hand. |

The script prints the table, at most 40 lines, and writes `<out>/hunks.tsv` with each row and each test.
`<out>/runs/` holds the JSON report and the log of each run.

## 4. Mutant mode

4.1 The mutant mode measures what the tests of a unit miss.
The [`seeder`](../../agents/seeder.md) agent writes the bugs from the source of the unit, and a hook stops it from reading a test.
It has no tool that reads a file past the hook (`seeder-blind-boundary.test.ts`).
An author who read the tests writes bugs that the tests catch, so do not write the bugs yourself after you read the tests.

4.2 The file of `--mutants` is a JSON array of edits, each with `path`, `find`, `replace`, and `bug`.
The script applies each edit to its file in place of the undo of a hunk, so §1.3 to §1.5 and the results of §3 apply.
An edit whose `find` text does not occur exactly one time in its file is `n/a`.
The plan copies the edits into `<out>/state.json`, so a new set of edits takes a new `--out`.

4.3 The baseline runs the direct test files of each file with `vitest run`, not `vitest related`, so a unit costs seconds for each edit.
A direct test file imports the file, or imports a script file, such as a consumer or a test helper, that imports the file.
The script finds them by the file that each import resolves to, also in a file that git does not track yet.
It follows one consumer between a test and the file.
A barrel that re-exports the file is not a consumer, so an import of the barrel is an import of the file.
Give a test that reaches the file through two consumers with `--tests`.
A file with no direct test file is `n/a`, and runs no test.

4.4 The direct test files of §4.3 run with the `test` script, which leaves out each browser test file.
With `--browser direct`, the script also runs, with the `test:browser` script, each direct test file that `vitest list` of that script includes.
A file with no such test file runs only its direct test files.

4.5 For an edit, `assertion` means that the tests catch it, and `survived` means that no test fails with it.
A `crash` catches a bug only when the code loads and then throws, such as after the edit removes a guard.
An edit that does not load is a bad seed.
A survivor is a fact, not a verdict.
The caller judges if the edit is equivalent, or if the unit needs a test.

4.6 For a local mutation check ([`workflow`](../workflow/SKILL.md) §1.4), select the files that carry the risk.
Save each diff outside the repository with `git diff -U0 -b --ignore-blank-lines $(git merge-base origin/main HEAD) -- <path>`.
Give the `seeder` the file, its diff, a limit of five edits and an output path outside the repository.
If `seeder` is unavailable, give a general agent the same instructions and diff.
Supply only a copy of the source without tests.
Keep the tests out of its reach (§4.1).

Combine the edits into one array (§4.2).
Run the edits with `--mutants`.
Run the survivors again with `--browser direct` where browser tests apply (§4.4).
Assess the results by §4.5 and `workflow` §1.5.

4.7 The [`Seed` workflow](../../../.github/workflows/seed.yml) samples changed `ui` source files independently of local checks.
Follow [`ci.md`](../workflow/ci.md) §3 for its comments.
