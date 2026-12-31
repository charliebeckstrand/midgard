---
name: workflow
description: Take a change from the first edit to an open draft pull request, and through its CI. It gives the tests, the docs, the commit, the gate, the browser check, the review, and the pull request. Use when you change a file of the repository, and before you report a change as done.
---

# Workflow

Do the steps in order.
Skip a step that the change does not need, and say in the pull request why a reviewer does not see it.
Each step names the agent or the skill that holds its detail.

## 1. Test

1.1 When you change behavior, add a test that fails without the change.
Behavior is each effect that a test can observe, such as a return value, a render, a call, or a log line.
A change to only comments, types, or Markdown changes no behavior.
Before the review of §5, give the proof to the [`prover`](../../agents/prover.md) agent, or run the [`prove`](../prove/SKILL.md) skill when you cannot start an agent.
Put each `survived` code hunk of the proof under `Not verified` in the `## Review` section.
Give the reason that no test kills it, such as a refactor, a type, or a dead branch.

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
An edit that changes nothing that a caller sees goes under `Not verified`, with the reason.
Each other edit is a gap in the tests.
When gaps stay, ask the person one time, with a decision card when the session has one, and not with an offer in plain text.
List the gaps, give the options, recommend one with a reason, and do its work while you wait.
A follow-up thread for the gaps starts only after the pull request merges.
Put each gap that the pull request does not close under `Not verified`.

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
The pre-push hook runs the same gate again, and the Turbo cache makes that run short.
Before the pull request opens, do not push to run the gate: the first push comes at §6.1.
Do not also run Biome, `check-types`, or Knip alone, because the gate runs them.
The pre-commit hook formats each staged file with Biome.
Outside a project thread, a hook of `.claude/settings.json` also formats each file that you edit.
Leave the full suites, the builds, and the browser suite to the CI of the pull request.

3.3 A wide diff can push the gate past a two-minute timeout.
Run `pnpm check` and `git push` with a ten-minute timeout, and never bypass hooks to beat one.

3.4 When the gate fails in a cloud session before it tests anything, give its output to the [`triage`](../../agents/triage.md) agent.

## 4. Browser check

4.1 Examine a UI change in a real browser before you report it as done.
A UI change is one that can alter what a page renders.
Examples are a change to a component, a hook, a recipe, a style, a catalog, or a demo.
A change to only comments or types is not a UI change.
For a refactor, also compare its pages with main.

4.2 Give the check to the [`inspector`](../../agents/inspector.md) agent, or follow the [`inspect`](../inspect/SKILL.md) skill when you cannot start an agent.

## 5. Review

5.1 First, read the diff of the branch for excess and for drift.
Excess is a part that the call sites do not need:

- a wrapper that only forwards;
- a prop or a parameter that each caller gives the same value;
- a one-use constant, type, or helper that only renames its value;
- an indirection where a direct call does the same work.

Drift is a name, a piece of copy, or a shape that differs from the form that its siblings use for the same idea ([CONVENTIONS.md](../../../CONVENTIONS.md) §8.7).
A sibling is a unit in the same folder, or a unit of the same kind.
When the siblings disagree, the form that most of them use wins.
Find the call sites and the siblings with a search.
A cut or a fix keeps each behavior that a caller or a test can observe.
Fix or reject each candidate under CLAUDE.md §1.5, and commit the fixes before the review of §5.2.
The pull request keeps no record of the candidates.
Name a candidate in the description only when it needs the assent of the person.
An example is a change of a kind that CLAUDE.md §3.2 lists.

5.2 Before you open the pull request, run the [`review`](../review/SKILL.md) skill on the branch.
When the change has no behavior (§1.1), you can skip the skill.
Then write the `## Review` section yourself in the form of [`rules.md`](../review/rules.md) §3.1, and name the skip and its reason under `Not verified`.
Fix or reject each finding under CLAUDE.md §1.5, and stop when the skill says that the review is done.
The skill writes the `## Review` section of the description ([`rules.md`](../review/rules.md) §3).

5.3 When a commit after the review changes more than the fixes of its findings, run the skill again.

## 6. Pull request

6.1 Push the branch, and open the pull request as a draft, only after the review of §5 is done.
The first body of the pull request is the body that the last round of the review read, with the `## Review` section.

When you skip the review under §5.2, make the folder of [`review`](../review/SKILL.md) §1.1.
Then prepare the two files of `review` §1.3.

Before the first push, run `review` §6.3 with the final section, also after a fix of a Nit.
Stop on failure and follow `review` §5.3 for a change after the last round.
Use the file that passed as the body (`gh pr create --draft --body-file "$W/body.md"`).
Do not copy the text by hand.

A cloud session opens the pull request right after its first push.
The CI review reads the description one time, when the pull request opens (`.github/workflows/claude-review.yml`), so a section that you add later does not get to it.
It merges by squash, so its title becomes the commit subject on `main`, and the `PR title` workflow checks the title with commitlint.

6.2 When the change has diagrams, such as the diagrams of the [`architect`](../../agents/architect.md) agent, put each diagram in the description, in the section that it explains.
An example is a diagram of the exports before and after a change, in a `## Migration` section.
Follow the [`diagram`](../diagram/SKILL.md) skill, §3.3.

6.3 To merge the base branch in, follow [`base.md`](base.md).

## 7. CI

7.1 When a CI job fails, the `Claude review` workflow posts a finding, or the `Seed` workflow posts a comment, follow [`ci.md`](ci.md).
