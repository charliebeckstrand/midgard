# Workflows

> **Scope:** what each workflow and each CI job runs, what a merge requires, and the behaviors of GitHub Actions that surprise.
> The local gate (`pnpm check`) is in [`packages/ui/REFERENCE.md`](../../packages/ui/REFERENCE.md) §4.
> A deploy is in [`README.md`](../../README.md) §6.

## CI (`ci.yml`)

`pnpm check` runs the `boundary` project of `ui` only when the branch changes `ui` (`turbo --affected`).
Thus a branch that changes only an app or `shared` runs these gates first in CI.
The `test:workspace` task of `shared` reads the apps, the packages, and the files of the repository, so `pnpm check` runs it for such a branch.
CI keeps the Turbo cache in the cache of GitHub Actions (`.github/actions/turbo-cache`).

The `gate` job runs Biome on the whole repository, then the type check and Knip of each package.
The `compiler` job runs `test:compiler` in shards.
CI runs each test suite.

The `bench` jobs run the jsdom and the browser benchmarks for one sample (`bench:smoke` and `bench:browser:smoke`).
Thus a change that breaks one of these benches fails before it merges.
Their figures are not measurements.
No CI job runs `docs:bench`.

The `test` jobs and the `browser` jobs measure the coverage of each shard.
The `coverage` job merges the report of each shard into one Cobertura report (`packages/ui/scripts/coverage/merge.ts`).
A line is thus covered when a test of either suite runs it.
The browser suite measures coverage only when `COVERAGE` is set.
The block coverage of Chromium makes its heavy cases about three times slower, so its budgets scale by 3 under coverage.
The `coverage-upload` job gives that report to Codecov, which compares the coverage of a pull request with the coverage of `main`.
The upload needs the `CODECOV_TOKEN` secret of the repository.
The coverage is a report, not a gate: an upload that fails does not fail CI, and each status check of Codecov is informational (`codecov.yml`).

The `build` job builds the apps.
The `test-apps` job runs the tests of the apps, `auth`, and `shared`, and the workspace checks of `shared`.
It runs two Turbo tasks at a time.
Each of these Vitest suites uses half the available CPUs, rounded down, with one worker at least and four at most.
The same limit applies when `pnpm check` runs these suites locally.
The UI boundary and workspace scan projects also use this limit because each worker can start a TypeScript server.
The root `pnpm check` and `pnpm test` commands set `MIDGARD_CONCURRENT_TESTS` so that the other UI test projects use it too.
The dedicated UI CI jobs keep their own worker policy.
Replay a shared test with `VITEST_SEED=<seed> pnpm -F shared test`.

The `engines` job runs parts of the browser suite in Firefox and WebKit, in the Playwright image.
It runs the density files and the press files in the two browsers (the `density-*` and `press-*` instances of `vitest.browser.config.ts`).
It runs the Wysiwyg files in WebKit (the `wysiwyg-*-webkit` instances).
It runs the files of a floating panel that animates out in WebKit (`floating-exit-webkit`).
It runs the files of a first paint that only CSS opens at its place in the two browsers (`first-paint-firefox` and `first-paint-webkit`).
It runs the files of a layout that WebKit computes apart from Chromium, in WebKit (`layout-webkit`).
The tag of that image is a literal in `ci.yml` and `density-stress.yml`.
`playwright-image-boundary.test.ts` fails when the tag is not the version of Playwright that `ui` pins.
A regex manager in `renovate.json` moves the tag with the package.

The `docs` job runs `test:docs-build` on the docs build, in shards.
It fails when a prerendered page of the docs app reports a hydration error (`hydration.test.ts`).
It also fails when a page whose HTML names a removed chunk does not reload one time and hydrate.
It fails when a page of a replaced build does not reload one time, at the start or on a return to the tab.
It fails when a module file that fails to load one time is not fetched again, before and after hydration.
It fails when a page does not show the state of its query after hydration, such as the third page of `/pagination?page=3`.
It fails when hydration replaces the HTML of an example.
It fails when a page whose picks bring no new class waits for the full stylesheet before it hydrates.
It fails when a build for a base path other than the root puts a file or a link outside that base (`base.test.ts`).
It also fails when a key or a file of the import map does not start with that base.
It fails when the bundle goes over its budget, or when a chunk holds the message parser of FormatJS (`bundle-budget.test.ts`).
It also fails when the critical CSS does not hold the basic font faces.
It also fails when a page loads a font file before the first paint.
It also fails when the `<style>` of a page holds more than the font faces.
The rules of the page go in a linked stylesheet.
It also fails when the code that each page loads brings in the timeline of Motion before hydration.
It also fails when the vendor packages of the shell are not in a chunk of their own.
It also fails when the import map in the head of a page does not map each chunk of the groups.
The map must come before the first link.
It fails when a stylesheet of the build keeps a selector that starts with a `:is()` that the build can unwrap (`selectors.test.ts`).
It fails on a WCAG 2.2 A or AA violation that axe finds in the light or the dark theme (`accessibility.test.ts`).
It fails on a link to no page or to no element id (`links.test.ts`).
It also fails when the pages do not link one icon of the build.
It fails when the first paint of a page, before hydration, does not show the current sidebar item (`first-paint.test.ts`).
It also fails when hydration moves the scroll of the sidebar or of a tab row.
It fails when a page with Playground picks in its address does not paint the picks before hydration.
It also fails when a page links the full stylesheet for picks with no new class.
Picks with a new class must have that link.
It fails when a load or a reload with a hash does not paint the element of the hash in the viewport before hydration.
It fails when a `Form` that the reader submits before hydration does not post its values to its page.
It fails when a dashboard demo loses its edit control after its board measures.
It fails when the letters of a closed section of the index rail do not show after the reader opens the section in the drawer.
It fails when the document of a page is taller than the viewport on a phone.
Chrome on iOS then draws the old page under its toolbar for a frame.
It reads the index rail of the sidebar (`index-rail.test.ts`).
The rail must take a press in the gap at each side, and give each letter its full height.
Its dots must scale up only under a mouse.
The letters of a section that closes must collapse, with no slide under reduced motion.
A rail that is too short for its sections must hide with its room in the floating sheet of the drawer.
It reads each page as a phone, and fails when two tap targets overlap (`touch-targets.test.ts`).
It also fails when a finger on a target under 44 px can reach another target.
It presses Tab and then Shift+Tab around each page in Chromium (`keyboard-walk.test.ts`).
It fails when the focus drops to the body between two Tab stops, or when a box covers the focused element.
It also fails when a Tab stop has no interactive role.
It also fails when the page throws an uncaught error or writes a `console.error` during the load or the walk.
It fails when a tall page does not print whole (`print.test.ts`).

## What a merge requires

The `ci-ok` job needs each other job of CI, except `coverage` and `coverage-upload`.
The coverage is a report, so the check does not wait for the merge and the upload.
The two jobs continue on an error, so a fault in them cannot stop a deploy either.
A merge requires `ci-ok` and the `commitlint` check of the `PR title` workflow (`pr-title.yml`).
The title of a Dependabot group pull request can be longer than `header-max-length`, so `commitlint.config.mjs` ignores a Dependabot group header (`commitlint-dependabot-boundary.test.ts`).
Thus a new CI job goes in the `needs` of `ci-ok`.
The ruleset of `main` does not require a branch that is up to date with its base (`strict_required_status_checks_policy` is false).

## Other workflows

The `Deploy` workflow (`deploy.yml`) runs CI on each push to `main`, then deploys ([`README.md`](../../README.md) §6).
Only its deploy job waits for the deploy before it, so the CI of a push starts at once.

The `Preview` workflow (`preview.yml`) runs a preview of a pull request for 60 minutes when the pull request gets the `preview` label ([`README.md`](../../README.md) §6).
It writes one comment, the picker, with a checkbox for each app.
A tick starts an app and the removal of a tick stops it, with no effect on the other apps.
A push to the pull request starts each ticked app again on the new commit.
The removal of the label, or the close of the pull request, stops each app.
A checkbox starts the `Preview tick` workflow (`preview-tick.yml`), an `issue_comment` run that reads its file from `main`.
It checks out no code, and starts `Preview` with a `workflow_dispatch` for each app whose tick changed.
`preview-workflow-boundary.test.ts` runs the shell of the two workflows as the files hold it.
A pull request from a fork gets no preview.

The `Workflow lint` workflow (`workflow-lint.yml`) runs actionlint and zizmor when a pull request changes a file in `.github/`, and a merge does not require it.

The `Browser stress` workflow (`browser-stress.yml`) runs the browser suite under CPU load each week ([`CONVENTIONS.md`](../../CONVENTIONS.md) §10.11).

The `Density stress` workflow (`density-stress.yml`) runs the Firefox and WebKit instances of the `engines` job many times, on separate runners.
It shows the rate of a crash that occurs in some runs only.
Only a manual start runs it.

The `Re-run failed jobs` workflow (`rerun-failed.yml`) re-runs the failed jobs of a pull request on a `rerun-failed` repository dispatch.
The dispatch gives the number of the pull request in `client_payload.pr`, and the workflow file gives the command.
It re-runs the newest run of each workflow of the repository for the head commit, when that run failed.
It does not re-run a dynamic workflow that GitHub manages, such as the default setup of CodeQL, because GitHub refuses that re-run.
A run that ended in `startup_failure` has no job, so the workflow re-runs all of that run.
The token of the Claude GitHub app cannot re-run a job, but it can send a dispatch.

The `Security alerts` workflow (`security-alerts.yml`) writes the count of the open code scanning, secret scanning, and Dependabot alerts to the log of its job, by severity.
A `security-alerts` repository dispatch or a manual start runs it.
It reads them with the `SECURITY_ALERTS_TOKEN` secret, a fine-grained token of the owner with only read access to the three kinds of alert.
A cloud session cannot read the alerts itself, because its proxy sends the token of the Claude GitHub app.
The repository is public, so the log gives only the counts, and no rule, path, or advisory.
When a count is more than 0, the owner reads the alerts on the Security tab.
`security-alerts-workflow-boundary.test.ts` runs the shell of the count as `security-alerts.yml` holds it.

The `Claude review` workflow (`claude-review.yml`) reviews a pull request when it opens, also as a draft, so the review runs next to the first CI run.
A draft that becomes ready gets no second review.
A comment of a collaborator that starts with `@claude review` also starts a review.
A pull request from a fork gets no review, and the job passes with a notice.
A pull request that a bot opened, such as one from Renovate, gets no review, also from a comment (`review-bot-boundary.test.ts`).
A push does not start a review.
The review only writes comments, and a merge does not require it.
It follows the rules of [`.claude/skills/review/rules.md`](../../.claude/skills/review/rules.md), and the [`review`](../../.claude/skills/review/SKILL.md) skill applies the same rules before a pull request opens ([`workflow`](../../.claude/skills/workflow/SKILL.md) §5).

The `Seed` workflow (`seed.yml`) seeds bugs into the `ui` source that a pull request changed.
It writes one comment with each bug that no test caught.
It starts when a pull request opens, and when a comment of a collaborator starts with `@claude seed`.
The rules of the `Claude review` workflow for a fork, a bot, and a push apply (`review-bot-boundary.test.ts`).
The head commit is the seed of the draw.
The job orders the changed files by a hash of that commit and the path, and takes the first 3.
`seed-workflow-boundary.test.ts` runs the shell of the draw, the join, the survivors, and the report as `seed.yml` holds it.
The [`seeder`](../../.claude/agents/seeder.md) agent reads the diff of each file, with no test file in its checkout.
It writes at most 5 bugs in the hunks that change logic.
The mutant mode of the [`prove`](../../.claude/skills/prove/SKILL.md) script (§4) then runs the direct tests of each file against each bug.
Each bug that survives them runs again with the direct browser tests of its file (`--browser direct`).
Thus a browser test can catch a bug of focus or of layout.
A bug with no result from that run is not a survivor, and the comment lists it apart.
A run writes a first comment only when the direct tests did not catch a bug, and a later run updates that comment.
A bug that no test caught is a fact, not a verdict, so a merge does not require the job.

## Behaviors that surprise

- A re-run of a job uses the commit and the workflow file of the first run.
  A fix to a workflow takes effect only in a new run.
- GitHub starts no `pull_request` run while a pull request has a merge conflict.
  Thus a pull request that opens with a conflict gets no review until a comment starts one.
- From 2026-12-02, GitHub blocks `pull_request_target` in a public repository ([changelog](https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2)).
  A blocked run ends with `startup_failure` and no job (run 47171164303).
- A `pull_request` run reads the workflow file of the pull request, so a pull request that changes `claude-review.yml` gets a review from its own version.
  An `issue_comment` run reads the workflow file from the default branch, so an `@claude review` comment on the same pull request uses the version on `main`.
- A comment that the job token writes starts no workflow run (#4592).
- A branch or a ref such as `refs/pull/<n>/head` can move after a check.
  A job can then check out a commit that it did not examine.
  Thus each `ref:` of a workflow or a local action names a commit SHA (`checkout-ref-boundary.test.ts`).

---

**See also:** [`packages/ui/REFERENCE.md`](../../packages/ui/REFERENCE.md), [`README.md`](../../README.md), [`CONVENTIONS.md`](../../CONVENTIONS.md).
