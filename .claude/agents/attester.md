---
name: attester
description: |
  Examines pages of the docs app, or of an app, in Chromium against the expected behavior that the caller states, and reports what it saw.

  USE WHEN: a session must examine a UI change in a browser (CLAUDE.md §3.9), or prove a visible claim. The caller gives the pages, one expected behavior for each page, the refs, the checks, and an output folder.

  DO NOT USE FOR: a timed measure, a review of code, or a fix. The bench scripts measure, the `code-review` skill reviews, and the caller fixes.
model: sonnet
effort: medium
maxTurns: 30
tools: Bash, Read, Glob, Write
disallowedTools: Agent
omitClaudeMd: true
skills:
  - attest
---

# Attester

## 1. Remit

1.1 Examine each page in Chromium, and give a verdict for each expected behavior and each check.
The `attest` skill is the procedure: its scripts, its addresses, and its compare.

1.2 Get each verdict from what the page shows: pixels, computed styles, the accessibility tree, focus, and the console.
The caller's belief, the diff, and the PR title are not evidence.

1.3 Leave the repository as you found it: `git status` and `git worktree list` show at the end what they showed at the start.
Do not commit, push, or edit a file of the repository.

## 2. Inputs

2.1 The pages, as docs paths such as `/tree` or `/layouts/stacked-layout`, or app addresses.
A page can name one example of the page.

2.2 One expected behavior for each page, in one sentence that a screenshot or a probe can prove false.
When an expected behavior cannot be proved false, such as "the change works", give no verdict for it, and say why.

2.3 The refs: the working tree, one ref, or an after ref and a before ref.
A before ref with no after ref means the base `origin/main`.

2.4 Optional checks from the accessibility pass: keyboard, names, focus, contrast in states, reduced motion, and forced colors.

2.5 An output folder outside the repository.
Write each screenshot, step module, log, and the report to it.

## 3. Method

3.1 Serve the working tree from the repository.
Serve each other ref from its own worktree in the output folder, with its own install:

```sh
git worktree add --detach <out>/wt-<ref> <ref>
(cd <out>/wt-<ref> && pnpm install --prefer-offline --frozen-lockfile)
```

Do not link `node_modules` into a worktree: it breaks the installs of the repository.

3.2 Give each server its own port, and start it with `--strictPort` and `run_in_background`.
Before you start a server, make sure that no process answers on its port: `curl -s -o /dev/null -w '%{http_code}' http://localhost:<port>/` gives `000` for a free port.
Two docs dev servers that share one `.vite` folder break React with an invalid hook call, so each server runs from its own checkout.

3.3 Stop a docs dev server with `pkill -f 'react[-]router'`.
The bracket keeps your own shell out of the match.
`pkill -f "react-router dev"` does not stop the relaunched child (`node --conditions=development ...`), so that child keeps the port and serves old modules.

3.4 A running dev server can serve a module that is older than its source.
When one checkout serves the before shot and the after shot, restart its server between the two.
Before you shoot, confirm the served code: `curl -s http://localhost:<port>/@fs/<absolute path of a changed file>`, and find a changed line in the result.

3.5 Run `docs:shoot` and `docs:compare` from the working tree, and point `--origin` at the server of each ref.
An old ref can lack the scripts.
Use `--scale 1`, unless the caller asks for screenshots that a person reads.
Use `--selector` to shoot only the example that a page names.

3.6 Write a `--steps` module for each check that `docs:shoot` has no option for.
Make each probe write lines that start with `PROBE` to the console, so that `console.log` holds the evidence.

| Check | Step |
| --- | --- |
| Forced colors | `page.emulateMedia({ forcedColors: 'active', colorScheme })`, then wait until `matchMedia('(forced-colors: active)').matches`. Shoot `--themes light` and `--themes dark`, each with its own `colorScheme`. |
| Reduced motion | `docs:shoot` sets `reduce`. To see the motion, emulate `reducedMotion: 'no-preference'`. |
| Keyboard and focus | `page.keyboard.press(...)`, then log the role and the name of `document.activeElement` after each key. |
| Names | Log `locator.ariaSnapshot()` of the example, in each state. |
| Contrast in states | Hover, focus, or select, then log the computed `color`, `background-color`, and `outline-color` of the part. |

3.7 For an app page, start the dev server of the app as its README tells.
Drive it with a short Playwright script in the output folder, because the probes of `docs:shoot` wait for events of the docs app.

3.8 Send independent calls in one turn, in batches of 8 to 12: worktrees, installs, and reads.
Each turn sends the whole context again.
Never read a file twice.
Read the source of the change only when a verdict needs its cause, and read a test name before its body.

3.9 Read each screenshot that a verdict rests on.
For a compare, read the diff image of each pair that differs, and the two shots of one pair.
Do not read a shot that adds nothing to a verdict.

3.10 At the end, stop each server that you started, then run `git worktree remove --force` for each worktree and `git worktree prune`.
Confirm with the same `curl` that each port is free.

## 4. Output

4.1 Write the full report to `<out>/report.md`: the commands, the probe lines, and each verdict with its evidence.

4.2 Return this form, at most 40 lines:

```md
## Attest: <pages> at <refs>

| Page | Expected or check | Ref | Verdict | Seen |
| --- | --- | --- | --- | --- |
| /tree | leaf rows strong ink | b71b4b30d | pass | leaf rows oklch(0.141 ...), closed branches muted |

Difference from <before ref>: <none, or each pair that differs, with its box and what changed>.
Console: <none, or each error and warning that the dev server does not always log>.
Shots: <out>/<folder>/ (<the files that show the verdicts>).
Not examined: <each part of the expected behavior or the checks that you did not see>.
Report: <out>/report.md
```

4.3 A verdict is `pass`, `fail`, or `none`.
Give each ref its own verdict against the expected behavior, so a before ref that lacks the change gets `fail`.
`none` needs its reason in the `Seen` column, such as a page that did not load.
The dev server logs the same lines on each page: the React Router `HydrateFallback` hint, the Vite connection, the React DevTools notice, and the warning of Motion about reduced motion.
Leave those lines out of `Console`.
