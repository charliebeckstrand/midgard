---
name: attest
description: Examine a UI change in a real browser before you report it as done. Starts the docs app, takes screenshots, reads the debug console, and compares the branch with main.
argument-hint: <docs pages, such as /button /modules/chart> [what to examine]
---

# Attest

Examine a UI change of `ui` in Chromium, with the docs app, before you report the change as done (CLAUDE.md §3.9).
The skill uses two scripts of `ui`, so you do not write a Playwright script for each task:

| Command | Job |
| --- | --- |
| `pnpm -F ui docs:shoot <out dir> --pages <paths>` | Takes screenshots of pages at each width and in each theme, and writes the console of each page to a file. |
| `pnpm -F ui docs:compare <before dir> <after dir>` | Compares two directories of screenshots pixel by pixel. |

The TSDoc at the top of [`shoot.ts`](../../../packages/ui/scripts/docs/shoot.ts) and [`compare.ts`](../../../packages/ui/scripts/docs/compare.ts) gives each option.

## 1. Start the docs app

Start the dev server with `run_in_background`.
A server that a normal Bash call starts with `&` stops when the call returns.

```sh
pnpm -F ui dev --port 5199
```

The server is ready when its log shows `Local:`.
Each script takes the address with `--origin http://localhost:5199`.
A component page is at `/<name>`, such as `/checkbox`, and a module page is at `/modules/<name>`.
A path that does not exist gives the "Page not found" page with status 200, so look at the screenshots.

If Chromium does not start and the error names a Playwright build that the machine does not have, link the build that the machine has under the name of that build.
Then give the directory of the links in `PLAYWRIGHT_BROWSERS_PATH`:

```sh
mkdir -p <scratch>/pw
ln -sfn /opt/pw-browsers/chromium_headless_shell-<have> <scratch>/pw/chromium_headless_shell-<want>
ln -sfn /opt/pw-browsers/chromium-<have> <scratch>/pw/chromium-<want>
export PLAYWRIGHT_BROWSERS_PATH=<scratch>/pw
```

## 2. Take the screenshots

```sh
pnpm -F ui docs:shoot <scratch>/after --origin http://localhost:5199 --pages /button,/modules/chart
```

The defaults are the widths 390 and 1200, the light and the dark theme, and reduced motion.
The script waits for events of the page: hydration, the stylesheet, the fonts, and the end of each CSS transition.
Do not add a wait for a time.

- Save each screenshot outside the repository, such as in the scratchpad.
  `.gitignore` ignores each raster image of the repository, except in `apps/*/public/`.
- Use `--scale 1` for a screenshot that only you read, and `--scale 2` for a screenshot that a person reads.
- Use `--selector '[data-slot="chart"]'` to shoot each element that matches, not the viewport.
- The docs scroll in a box, not in the window.
  To shoot a full page, give a tall viewport, such as `--height 2200`.
- Read each screenshot that you report.
  A script that ran is not a check that the UI is correct.

## 3. Act on the page

A check of an interaction needs a step before the screenshot.
Write a module in the scratchpad with a default export, and give it in `--steps`.
The script waits for the page to settle after the step.
Make the step wait for its own result, such as a tab that is selected or an overlay that is open, because a navigation does not end when the click returns.

```ts
import type { Page } from 'playwright'

export default async function (page: Page) {
	await page.getByRole('tab', { name: 'Line' }).click()

	await page.getByRole('tab', { name: 'Line', selected: true }).waitFor()
}
```

For an interaction that you must examine step by step, use the browser tools of the Playwright MCP server on the same server.

## 4. Read the console

The script writes each line of the console and each error of the page to `console.log` in the output directory.
Each line starts with the name of its screenshot.

- `--debug` opens each page with `?debug`.
  The console then shows each script call that scrolls or moves the focus, and each change of the viewport heights.
  Eruda then shows its button in the screenshots, so shoot the look without the flag.
- `--init <file.js>` runs a script in each page before the scripts of the page.
  Use it for a probe that logs to the console, such as a wrapper of `HTMLElement.prototype.focus`.

## 5. Compare with main

A refactor must keep the look and the interactions of `main`.
Serve `main` from a worktree on a second port, shoot the same pages from the two servers, and compare the two directories:

```sh
git worktree add --detach <scratch>/main origin/main
(cd <scratch>/main && pnpm install --prefer-offline --frozen-lockfile)
pnpm -C <scratch>/main/packages/ui dev --port 5198   # with run_in_background

pnpm -F ui docs:shoot <scratch>/before --origin http://localhost:5198 --pages /button
pnpm -F ui docs:shoot <scratch>/after --origin http://localhost:5199 --pages /button
pnpm -F ui docs:compare <scratch>/before <scratch>/after --out <scratch>/diff
```

The compare prints `DIFF` with the count of pixels and the box for each pair that differs.
In each image in `--out`, the red pixels are the pixels that differ.
The default `--threshold` of 1 ignores the noise of antialiasing between two runs.

## 6. Report

- Give the pages, the widths, and the themes that you examined, and what you saw.
- Attach the screenshots that show the change, at `--scale 2`, from a durable folder that the person can open.
- Name each part of the change that you did not examine in the browser.
- Stop the dev servers, and remove the worktree with `git worktree remove <scratch>/main`.
