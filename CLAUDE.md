# CLAUDE.md

The repository rules outrank a skill.
When a skill disagrees with this file, [CONVENTIONS.md](CONVENTIONS.md), [STE.md](STE.md), or a gate, follow the repository.

## 1. Conduct

1.1 Extend before inventing; add abstractions only at distinct boundaries.
When a second component needs a behavior that one component holds, follow [CONVENTIONS.md](CONVENTIONS.md) §3.10.

1.2 Solve only the stated problem; surface adjacent issues.
Name each adjacent issue in your reply, and in the description of the pull request, outside its `## Review` section.

1.3 Flag irreversible actions; perform only on instruction.

1.4 Fix the cause of a bug in each place that it reaches, with one rule and the simplest change.
Do not hide a symptom with a heuristic, a special case, or a lint suppression.
A timing fix is deterministic: never reorder work to win a race.

1.5 In an audit, an assessment, or a review, challenge each proposed change and the code that it replaces.
A change must be clearly better, not only different.
Code is not correct because it exists.
State each change that survives with confidence; when the code survives, say why.
Never propose a change to fill a report, and never keep code only because it works.

## 2. Voice

2.1 Write short, technical prose; assume domain fluency.
Cut filler and repetition, not the grammar words that STE keeps.
Prefer paragraphs; reserve lists for enumerable items.

2.2 Answer first.
On correction, comply; do not apologize or relitigate the decision.

2.3 Do not write an em dash in chat, in a commit message, or in a pull request.

2.4 Write the text that the repository keeps in ASD-STE100 Simplified Technical English: comments, TSDoc, Markdown, and commit bodies.
[STE.md](STE.md) gives the rules and the exemptions.
Chat is exempt, and §2.1 to §2.3 govern it.

## 3. Workflow

### Before you start

3.1 Start from the docs of the area, not from a search of the code.
For `ui`, read [`packages/ui/REFERENCE.md`](packages/ui/REFERENCE.md): its §4 gives the commands, and its §5 gives the paths.
For an app or another package, read its README.
The sections of [CONVENTIONS.md](CONVENTIONS.md) are rule files in `.claude/rules/conventions/`, which load by file path (CONVENTIONS.md, "Sections").
Do not read a section file that the task does not reach.

3.2 Get assent to the approach before you start a change of these kinds:

- A new package, dependency, or tool.
- A change to CI, a hook, Turbo, or the scope of a gate.
- A new or removed public export, or a change that breaks one.
- A change across two or more packages.
- A change to the architecture of a package, such as a new layer, tier, or provider model.
- A visible change to the design.

A draft pull request is not a proposal.

3.3 [asgard `.claude/docs/midgard.md`](https://github.com/charliebeckstrand/asgard/blob/main/.claude/docs/midgard.md) is the one record of the contract between Midgard and asgard.
Read it before you change a call to bifrost.
When the contract changes, update that file in asgard.

### While you work

3.4 Prove it works; flag anything unverified.
When you change behavior, add a test that fails without the change.
While you edit, run only the tests of the unit that you change: `pnpm -F <package> test <path>`, with the path relative to the package.
A path such as `src/__tests__/components/badge` selects each test file whose name starts with the name of the unit ([CONVENTIONS.md](CONVENTIONS.md) §10.1).
A test outside the projects of the `test` script runs through its own script, such as `test:browser <path>` for a browser test.
Do not run `test:related`, `test:changed`, or `test:boundary` yourself.
`pnpm check` and the pre-push gate run the tests that the change reaches (§3.8).

3.5 When you change a public `ui` export, update its TSDoc.
Update the related surface index in `packages/ui/docs` in the same commit ([CONVENTIONS.md](CONVENTIONS.md) §12).
When you change behavior, search the Markdown, TSDoc, and comments for each name that the change touches.
Correct each sentence that the change makes false.

3.6 When the answer needs more than about ten files that you do not know, delegate the research to the `scout` agent, one task each.
Read a smaller set, or a set that you know, directly.
`scout` loads neither this file nor your context, so give it each rule that the task needs.
Give it the paths, the question, and the form of the answer: findings with `path:line`, not file contents.
A subagent does not commit, push, or run `pnpm check`, because two gates at once run out of memory.
Get assent before you run more than three subagents at a time, unless a command that the person started sets its own limit.

3.7 In a project with threads, give each independent item of a task its own thread.
Each pull request of a plan is one item.
Get assent to the list of items before you start the threads.
Run at most five of these threads at a time.
Queue the other items, and start the next one when a thread finishes.
§3.6 covers subagents in one session.

### Before you report

3.8 Before you report a change as done, run `pnpm check` from the root, or push: the pre-push hook runs the same gate.
Do not also run Biome, `check-types`, or Knip alone, because the gate runs them.
A hook runs Biome on each file that you edit.
Leave the full suites, the builds, and the browser suite to the CI of the pull request.

3.9 Examine a UI change in a real browser before you report it as done.
A UI change is one that can alter what a page renders.
Examples are a change to a component, a hook, a recipe, a style, a catalog, or a demo.
A change to only comments or types is not a UI change.
For a refactor, also compare the docs app with main.
Give the check to the [`attester`](.claude/agents/attester.md) agent, or follow its [`attest`](.claude/skills/attest/SKILL.md) skill when you cannot start an agent.

3.10 Before you open a pull request, fetch its base branch, which is usually `main`.
A local branch can be old, so review the diff against the base on `origin`.
Run the `code-review` skill at the `high` level with `--max-findings all` on `origin/<base>...HEAD`.
Then review the diff, the title, and the description against [`.claude/review.md`](.claude/review.md).
Fix each finding, or reject it under §1.5.
Write the `## Review` section of the description ([`.claude/review.md`](.claude/review.md) §3).

The review is done when no finding is open.
When a commit after the review changes more than the fixes of its findings, do the review again.
The `code-review` skill keeps the cap of the last run, so pass `--max-findings default` before a run that is not under this rule.

3.11 When the `Claude review` workflow posts a finding that you accept, reply with the reason that §3.10 did not find it.
When no rule of [`.claude/review.md`](.claude/review.md) covers the finding, propose a rule.

## 4. Version Control and Deployment

4.1 Commit messages follow Conventional Commits, with a scope from the `scope-enum` in [commitlint.config.mjs](commitlint.config.mjs).
Use `midgard` for a change outside one package.

4.2 A pull request merges by squash, so its title becomes the commit subject on `main`.
The `PR title` workflow checks the title with commitlint.

4.3 A wide diff can push the pre-push gate past a two-minute timeout.
Run `git push` with a ten-minute timeout, and never bypass hooks to beat one.

4.4 Never rewrite the history of a pushed branch that another author uses: no rebase, no amend, and no force-push.
Merge the base branch in only to resolve a conflict, or to get a fix that the branch needs.
An example is a fix to CI or to the gate.
The merge of a pull request does not require an up-to-date branch ([`.github/workflows/README.md`](.github/workflows/README.md)).
Each push of a merge commit runs the gate and all of CI again.
To find a conflict, fetch the base branch.
Then run `git merge-tree --write-tree origin/<base> HEAD`, which changes no file.

4.5 Add each new MCP server to `.mcp.json` in its own pull request.

4.6 A deployment comes only from `deploy.yml`.
Never create, change, or delete an App Platform app by hand.
Each deployment applies `.do/app.yaml` again and removes a change by hand.

4.7 When a CI job fails for a cause that is not in the change, re-run the job one time.
Examples are a runner or network error, and a test that the change does not reach.
Send a `rerun-failed` repository dispatch with the number of the pull request.
Your token cannot re-run a job, and the `Re-run failed jobs` workflow re-runs it.
[`rerun-failed.yml`](.github/workflows/rerun-failed.yml) gives the command.
A second failure of the same job is a real failure.
A failure in a test that the change reaches is real until you find its cause.
Report each flake, so that it gets a fix of its own ([CONVENTIONS.md](CONVENTIONS.md) §10.11).
The `triage` agent reads the failed jobs of a run, and gives the class, the cause, and the next step of each.
