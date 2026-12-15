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
Write the diff of each such file to a folder outside the repository, with `git diff -U0 -w --ignore-blank-lines <base> -- <path>`.
Give each file, its diff, at most 5 edits, and an output path to one call of the [`seeder`](../../agents/seeder.md) agent.
When you cannot start that agent, copy the source to a folder outside the repository, remove each test file from the copy, and give the body of `seeder.md` and the copy to a general agent.
Join the edits into one file, and give it to the `prover` agent (`prove` §4).
The direct tests do not include the browser tests.
Thus give the edits that survive, in a new file, to `prover` again, with the browser test files of their units (`--browser`).

1.5 Sort each edit that survives.
An edit that changes nothing that a caller sees goes under `Not verified`, with the reason.
Each other edit is a gap in the tests.
When gaps stay, ask the person one time, with a decision card when the session has one, and not with an offer in plain text.
List the gaps, give one option as the recommendation with a reason, and do the work of that option while you wait.
Use these options, word for word:

| Option | Consequence |
| --- | --- |
| Add tests in this PR | I add a test that fails with each surviving bug, in this PR, before it merges. |
| Add tests in a follow-up thread | When this PR merges, I start a new thread that adds the tests. If the PR closes without merging, no thread starts. |
| Add no tests | No tests are added. The PR lists each surviving bug under Not verified. |

Recommend the first option when the tests are small and in the units that the change touches.
Recommend the second option when the gaps were in the code before the change, or need browser tests.
For the second and the third option, put each gap under `Not verified`.

## 2. Docs

2.1 When you change a public `ui` export, update its TSDoc.
Update the related surface index in `packages/ui/docs` in the same commit ([CONVENTIONS.md](../../../CONVENTIONS.md) §12).

2.2 When you change behavior, search the Markdown, the TSDoc, and the comments for each name that the change touches.
Names include an export, a prop, a key, a data attribute, a CSS variable, and a file name.
Search for a key alone and with its owner, such as `toast` and `sou.toast`, because a comment often names a key alone.
When the matches reach more than about ten files that you do not know, give the search to the [`scout`](../../agents/scout.md) agent (CLAUDE.md §3.4).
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
Write it by [`rules.md`](../review/rules.md) §3.1.
A cloud session opens the pull request right after its first push.
The CI review reads the description one time, when the pull request opens (`.github/workflows/claude-review.yml`), so a section that you add later does not get to it.
It merges by squash, so its title becomes the commit subject on `main`, and the `PR title` workflow checks the title with commitlint.

6.2 When the change has diagrams, such as the diagrams of the [`architect`](../../agents/architect.md) agent, put each diagram in the description, in the section that it explains.
An example is a diagram of the exports before and after a change, in a `## Migration` section.
Follow the [`diagram`](../diagram/SKILL.md) skill, §3.3.

6.3 To merge the base branch in, follow [`base.md`](base.md).

## 7. CI

7.1 When a CI job fails, or the `Claude review` workflow posts a finding, follow [`ci.md`](ci.md).
