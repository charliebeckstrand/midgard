---
name: workflow
description: Use when you change a repository file. Take the change from the first edit through review, a draft pull request and CI.
---

# Workflow

Do the steps in order.
Skip a step that the change does not need.

## 1. Test

1.1 When you change behavior, add a test that fails without the change.
Behavior is each effect that a test can observe, such as a return value, a render, a call, or a log line.
A change to only comments, types, or Markdown changes no behavior.
Before the review of §5, give the proof to the [`prover`](../../agents/prover.md) agent, or run the [`prove`](../prove/SKILL.md) skill when you cannot start an agent.
Examine each `survived` code hunk of the proof.
Tell the person why no test kills it, such as a refactor, a type, or a dead branch.

1.2 While you edit, run only the tests of the unit that you change: `pnpm -F <package> test <path>`, with the path relative to the package.
A path such as `src/__tests__/components/badge` selects each test file whose name starts with the name of the unit ([CONVENTIONS.md](../../../CONVENTIONS.md) §10.1).
A test outside the projects of the `test` script runs through its own script, such as `test:browser <path>` for a browser test.

1.3 Do not run `test:related`, `test:changed`, or `test:boundary` yourself.
The gate of §3 runs the tests that the change reaches.

1.4 When the change alters behavior in a source file of `ui`, seed bugs into it before the review of §5, so that the review and CI read finished tests.
Write the diff of each such file to a folder outside the repository, with `git diff -U0 -b --ignore-blank-lines $(git merge-base origin/main HEAD) -- <path>`.
Give each file, its diff, at most 5 edits, and an output path to one call of the [`seeder`](../../agents/seeder.md) agent.
When you cannot start that agent, copy the source to a folder outside the repository, remove each test file from the copy, and give the body of `seeder.md`, the copy, and the diffs to a general agent.
Join the edits into one file, and give it to the `prover` agent (`prove` §4).
The direct tests do not include the browser tests.
Thus give the edits that survive, in a new file, to `prover` again, with `--browser direct` (`prove` §4.4).

1.5 Sort each edit that survives.
For an edit that changes nothing that a caller sees, explain why.
Each other edit is a gap in the tests.
When gaps stay, ask the person one time, with a decision card when the session has one, and not with an offer in plain text.
List the gaps, give the options, recommend one with a reason, and do its work while you wait.
A follow-up thread for the gaps starts only after the pull request merges.
Describe each unresolved gap in the pull request.

## 2. Docs

2.1 When you change a public `ui` export, update its TSDoc.
Update the related surface index in `packages/ui/docs` in the same commit ([CONVENTIONS.md](../../../CONVENTIONS.md) §12).

2.2 When you change behavior, search the Markdown, the TSDoc, and the comments for each name that the change touches.
Names include an export, a prop, a key, a data attribute, a CSS variable, and a file name.
Search for a key alone and with its owner, such as `toast` and `sou.toast`, because a comment often names a key alone.
When the matches reach more than about ten files that you do not know, give the search to the [`scout`](../../agents/scout.md) agent (CLAUDE.md §3.3).
Correct each sentence that the change makes false.

## 3. Commit and gate

3.1 A commit message follows Conventional Commits, with a scope from the `scope-enum` in [`commitlint.config.mjs`](../../../commitlint.config.mjs).
Use `midgard` for a change outside one package.

3.2 Run `pnpm check` from the root.
Leave Biome, `check-types` and Knip to the gate.
The pre-commit hook formats staged files.
Leave the full suites, builds and browser suite to CI.

3.3 Use a ten-minute timeout for both `pnpm check` and `git push`.
The pre-push hook repeats the gate with the Turbo cache.
Never bypass a hook to avoid a timeout.

3.4 When the gate fails in a cloud session before it tests anything, give its output to the [`triage`](../../agents/triage.md) agent.

## 4. Browser check

4.1 Examine a UI change in a real browser before you report it as done.
A UI change is one that can alter what a page renders.
Examples are a change to a component, a hook, a recipe, a style, a catalog, or a demo.
A change to only comments or types is not a UI change.
For a refactor, also compare its pages with main.

4.2 Give the check to the [`inspector`](../../agents/inspector.md) agent, or follow the [`inspect`](../inspect/SKILL.md) skill when you cannot start an agent.

## 5. Review

5.1 Check the branch diff against the callers and similar code.
Look for redundant wrappers, parameters that all callers set to the same value and helpers that only rename a value.
Follow the usual local form for names, text and structure ([CONVENTIONS.md](../../../CONVENTIONS.md) §8.7).
Keep the behavior that callers and tests observe.
Apply CLAUDE.md §1.5 to each proposed edit.
Commit the fixes before independent review.

5.2 Run [`review`](../review/SKILL.md) before you open the pull request.
You can skip independent review only for a change without behavior (§1.1).

5.3 For fixes, follow `review` §2.
Run a new review if a later commit adds work outside those fixes.

## 6. Pull request

6.1 After §5, check the title and description against the final diff ([review rules](../review/rules.md) §3).
Use the same rules if you skipped independent review.
Use a title that passes commitlint, because the squash merge uses it as the commit subject on `main`.

Wait until the gate and review steps are complete before the first push.
Open the pull request as a draft.
In a cloud session, open it immediately after the push.

6.2 Put each diagram next to the text that it explains ([`diagram`](../diagram/SKILL.md) §3.3).

6.3 To merge the base branch in, follow [`base.md`](base.md).

## 7. CI

7.1 Follow [`ci.md`](ci.md) for failed jobs, Claude review findings and Seed comments.
