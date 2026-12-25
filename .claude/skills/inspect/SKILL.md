---
name: inspect
description: Examine a UI change in a real browser before you report it as done. Starts the docs app, takes screenshots, reads the debug console, and compares the branch with main.
argument-hint: <docs pages, such as /button /modules/chart> [what to examine]
---

# Inspect

Examine a UI change in Chromium before you report the change as done ([`workflow`](../workflow/SKILL.md) §4).
For a page of the docs app, the skill uses two scripts of `ui`, so you do not write a Playwright script for each task:

| Command | Job |
| --- | --- |
| `pnpm -F ui docs:shoot <out dir> --pages <paths>` | Takes screenshots of pages at each width and in each theme, and writes the console of each page to a file. |
| `pnpm -F ui docs:compare <before dir> <after dir>` | Compares two directories of screenshots pixel by pixel. |

The TSDoc at the top of [`shoot.ts`](../../../packages/ui/scripts/docs/shoot.ts) and [`compare.ts`](../../../packages/ui/scripts/docs/compare.ts) gives each option.

## 1. Start the docs app

Start the dev server with `run_in_background`.
A server that a normal Bash call starts with `&` stops when the call returns.

```sh
pnpm -F ui dev --strictPort
```

The docs app serves at `http://localhost:3456`, the port of `src/docs/vite.config.ts`, and `docs:shoot` uses that address by default.
The server is ready when its log shows `Local:`.
A component page is at `/<name>`, such as `/checkbox`.
Each other page is at its folder path under `src/docs/pages`, such as `/modules/chart`.
A path that does not exist gives the "Page not found" page with status 200, so look at the screenshots.

With `--strictPort`, the server stops when the port is in use, and does not move to another port.
Then stop the process that holds the port, and start the server again.
Stop a server with `kill $(lsof -ti tcp:<port> -sTCP:LISTEN)`.
The process that holds the port stops, and its parent processes then stop.
`pkill -f "react-router dev"` does not stop the relaunched child (`node --conditions=development ...`), so that child keeps the port.

A dev server can serve a module that is older than its source.
When one checkout serves the before screenshots and the after screenshots, restart its server between the two.
To confirm the served code, run `curl -s http://localhost:3456/@fs/<absolute path of a changed file>`.
Then find an identifier or a string literal of the change, because Vite transforms the JSX.
Two docs dev servers that share one `.vite` folder break React with an invalid hook call.
So each server runs from its own checkout.

The dev server does not prerender, so it shows no server HTML.
To check the first paint or the hydration of a page, stop the dev server, and serve the build at the same address.
`docs:preview` serves at the port of `PORT`, 3456 by default, and stops when the port is in use:

```sh
pnpm -F ui docs:build
pnpm -F ui docs:preview   # with run_in_background
```

For a change to an app, start the dev server of the app.
Examine its pages with the browser tools of the Playwright MCP server, or with a Playwright script.
The probes of `docs:shoot` wait for events of the docs app, so the script does not work on an app.
To compare an app with main, write the screenshots of each ref to its own folder, and compare the two folders with `docs:compare`.
A script outside the repository loads Playwright with `require('node:module').createRequire('<repo>/packages/ui/package.json')('playwright')`.

In a cloud session, the session-start hook links the Playwright builds that the pinned Playwright asks for, so Chromium starts.
A session can start without the hook, or on a machine that the hook does not set up.
When Chromium does not start and the error names a Playwright build that the machine does not have, link the build that the machine has under the name of that build:

```sh
mkdir -p <scratch>/pw
ln -sfn /opt/pw-browsers/chromium_headless_shell-<have> <scratch>/pw/chromium_headless_shell-<want>
ln -sfn /opt/pw-browsers/chromium-<have> <scratch>/pw/chromium-<want>
```

Then put `PLAYWRIGHT_BROWSERS_PATH=<scratch>/pw` before each command that starts Chromium, such as `PLAYWRIGHT_BROWSERS_PATH=<scratch>/pw pnpm -F ui docs:shoot ...`.
An `export` does not carry to the next Bash call.

## 2. Take the screenshots

```sh
pnpm -F ui docs:shoot <scratch>/after --pages /button,/modules/chart
```

The defaults are the widths 390 and 1200, the light and the dark theme, and reduced motion.
The script waits for events of the page: hydration, the stylesheet, the fonts, and the end of each CSS transition.
Do not add a wait for a time.

- Save each screenshot outside the repository, such as in the scratchpad.
  `.gitignore` ignores each raster image of the repository, except in `apps/*/public/` and the `icon.png` and `opengraph-image.png` of an app.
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

A step module runs in Node, so its `console.log` does not reach the `console.log` file of the output.
Write each probe line with `appendFileSync` to a file in the output directory, with the theme and the width in the line.
These steps do the checks of the accessibility pass:

| Check | Step |
| --- | --- |
| Forced colors | `page.emulateMedia({ forcedColors: 'active' })`, then wait until `matchMedia('(forced-colors: active)').matches`. The theme of `docs:shoot` sets the color scheme, so one run covers both themes. |
| Reduced motion | `docs:shoot` sets `reduce` and disables animations in each shot, so a shot cannot show motion. Emulate the preference, start the motion, and log `document.getAnimations()` and the computed `transition`. |
| Keyboard and focus | `page.keyboard.press(...)`, then log the role and the name of `document.activeElement` after each key. |
| Names | Log `locator.ariaSnapshot()` of the part, in each state. |
| Contrast in states | Hover, focus, or select, then log the computed `color`, `background-color`, and `outline-color` of the part. |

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
pnpm -C <scratch>/main install --frozen-lockfile --prefer-offline --ignore-scripts
pnpm -C <scratch>/main/packages/ui dev --port 3457 --strictPort   # with run_in_background

pnpm -F ui docs:shoot <scratch>/before --origin http://localhost:3457 --pages /button
pnpm -F ui docs:shoot <scratch>/after --pages /button
pnpm -F ui docs:compare <scratch>/before <scratch>/after --out <scratch>/diff
```

With `--ignore-scripts`, the `prepare` step of the root does not write the git hooks of the repository.

The compare prints `DIFF` with the count of pixels and the box for each pair that differs.
In each image in `--out`, the red pixels are the pixels that differ.
The default `--threshold` of 1 ignores the noise of antialiasing between two runs.

## 6. Report

- Give the pages, the widths, and the themes that you examined, and what you saw.
- Attach the screenshots that show the change, at `--scale 2`, from a durable folder that the person can open.
  In a project thread, copy them to `/mnt/project-files`.
- Name each part of the change that you did not examine in the browser.
- Stop the dev servers, and remove the worktree with `git worktree remove <scratch>/main`.
