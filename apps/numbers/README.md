# Numbers

A number game for one player, or for one player against the CPU.
A draw gives a number from 1 to 1000.
Put each number in one of 20 slots, so that the slots go up from the top to the bottom.
When no empty slot can take the number, the game ends.
Put a number in each slot to win.

```bash
pnpm --filter numbers dev
```

The app runs on port 3004.
The game runs in the browser, and it needs no session.
Sign-in is optional (see [Sign-in](#sign-in)).

```bash
pnpm --filter numbers test
```

## The rules

`src/utilities/game.ts` holds the rules as pure functions.
Each run has a deck of 20 different numbers, which its seed gives, and each draw gives the next number of the deck.
A slot can take a number when it is empty, each number above it is smaller, and each number below it is larger.

## The seed

Each run has a seed, which is the last segment of its address, such as `/k3x9q2`.
The same seed gives the same numbers in the same order, so a reader can send a run to another reader.
A seed has 1 to 32 lower-case letters and digits, so a reader can also type a word, such as `/charlie`.
Another address has no page.

`src/utilities/seed.ts` makes the seeds and the random source of a seed.
The seed goes through FNV-1a to a 32-bit state, Mulberry32 steps the state, and a partial Fisher-Yates shuffle takes the deck.

| Route | Page |
| --- | --- |
| `/` | `proxy.ts` sends the reader to the address of a new seed (`307`) |
| `/k3x9q2` | The run of the seed |
| `/vs` | `proxy.ts` sends the reader to the address of a new seed against the CPU (`307`) |
| `/vs/k3x9q2` | The run of the seed against the CPU (see [Vs CPU](#vs-cpu)) |

Standard and Vs CPU in the menu, and Numbers in the trail, link to `/` and `/vs`.
A plain click goes to the address of a new seed (`useNewRunClick`), so the navigation needs one request.
Through the link address, it needs three requests in a row.
The proxy sends a redirect, Next sends a second redirect that puts back the `_rsc` parameter, and then the page comes.
A new tab opens the link address, and the proxy sends it to a new seed.

Each page of a run preloads the run of a new seed in the other mode (`RunPreloadProvider`).
After the page loads, in idle time, Next prefetches the whole page of that seed, so the preload does not slow the page that the reader opened.
Thus a switch from Standard to Vs CPU, or back, needs no request.
A switch takes the preloaded seed once.
The page reads the session in a private cache, so the prefetch has the menu of a signed-in reader too.
A prefetch is stale after 5 minutes, and a switch after that time gets the page from the server.

A Reset starts the run of a new seed in place, in the same mode, and adds its address to the history.
The item of the mode of the page in the menu, such as Standard on a solo run, is the same Reset (`RunResetProvider`).
While the run goes on and has a placed number, Reset asks the reader to confirm (`useConfirm` of `ui`).
After a bust or a win, or before the first placement, Reset does not ask.
A link, Back, and Forward start the run of the seed of the address again, from its start.
The question stays open across a navigation, so a Reset that the reader confirms after a link, Back, or Forward does nothing: the run that it names is gone.

Share seed in the share menu of the bottom bar copies the address of the run.
Against the CPU, the address holds the seed only.
A reader of the link gets the same numbers, and plays against the CPU at the level of their own setting.
Share screenshot in the same menu draws the page, as the screen shows it, to a PNG (`rasterizeElement` of `ui/core`, `src/utilities/screenshot.ts`).
It gives the image to the share sheet of the device, or saves it where the browser cannot share a file.

`src/hooks/use-game.ts` holds the state of one game and its actions: Draw, place, and Reset.

## The page

The header shows a trail, the How to play button, the settings, and a menu.

The How to play button opens a dialog with an accordion of two sections: Rules and Vs CPU.
Rules is open when the dialog opens, and one section is open at a time.

The solo route (Standard in the menu) is the home of the app, so its trail is only `Numbers`.
Another route adds its name, such as `Numbers › Vs CPU`, where Numbers leads to the solo route, as the Standard item of the menu does.
A narrow trail gives way from the left, as the trails of Places and Elections do.

The menu has Standard (a new solo seed) and Vs CPU (a new seed against the CPU).
Under a divider is Leaderboard.
Under a second divider, the menu has Sign in.
For a signed-in reader, it has Verify email until the email is verified, then Stats and Sign out.
The item of the route of the page is extra bold (`aria-current`): Vs CPU on a run against the CPU, and Standard else.

The code of the Leaderboard dialog and the How to play dialog is not in the first code of a run page.
It loads in idle time after the hydration, or sooner when the menu opens or on a pointer or a focus on the How to play button.
A press before the load opens the dialog when the code arrives.

A segment in the settings switches two tabs: "UI" has the appearance pickers of `ui`, and "Game" has the settings of the game (see below).
Each segment of the app (in the settings, Stats, and Leaderboard) slides to the panel of the new tab.
A bar under the header holds the drawn number and, with Auto-draw off, Draw.
A Reset button at the right of the bar, apart from it, starts the next run at each step.
The bar keeps one height with Draw and without it.
The number rolls from the shown number to each new number through the `Odometer` of `ui`, also to the first number of a new run.
A roll covers at least 100 (`minChange`), so a near number rolls from 100 away.
The first number of the run that the page opens with shows at once.

The 20 slots are buttons.
Only a slot that can take the drawn number is on, with an amber outline.
A filled slot shows its number in a soft green, and it stays off.
When the drawn number has no slot, a dashed line and the number show between the two numbers that it goes between, and the number in the bar is red.
After a bust or a win, the bar has no Draw.

A bar at the bottom shows the score at its start: the count of the filled slots, of 20, while Show score is on.
The score has no visible label, and only a screen reader hears "Score".
A share button at the right of the bar, apart from the score, opens a menu with Share seed and Share screenshot.
With Show score off, the bar holds only the share button.
A screen reader hears the score at a bust.

Only the slots scroll, in a box between the two bars, so the bars never cover a slot that has the focus.
The page box is the height of the visible area (`h-dvh`), so the bottom bar is above the toolbar of Safari and of Chrome.
The two bars have no paint, so the slots scroll between them on the page background.
A border spans the bottom of the top bar and the top of the bottom bar, and the slots have 1rem of space inside the borders.
Each bar has 1rem of space at each side and 0.5rem above and below, and the drawn number and the score are flush with the slots.
At the end of a run, the score number is green for a win, and amber for a tie or a loss.
The score has no fill and no padding.
A solo win makes the score green with a check.
A solo bust makes it amber.

An action can turn off the button that the reader pressed.
The focus then moves to the first slot that can take the number, or else to Draw, or else to Reset.

## Settings

The Game tab of the settings has a picker above three switches:

| Setting | Default | What it does |
| --- | --- | --- |
| CPU difficulty | Normal | The level of the CPU in Vs CPU: Easy, Normal, or Hard (see [Vs CPU](#vs-cpu)). |
| Auto-draw | On | The game draws each number itself: at the load of the page, after each placement, after a Reset, and when the setting comes on during a run. The bar has no Draw button. |
| Placement order | On | At the end of a run, each filled slot shows the order of its placement to its left, also in the column of the CPU. The order is the position of the number in the deck. |
| Show score | On | The bar at the bottom shows the score. |

Each setting is in a cookie (`numbers-auto-draw`, `numbers-show-score`, `numbers-placement-order`, and `numbers-difficulty`, `src/utilities/settings.ts`).
The page reads the cookies of the request, so the server renders the Draw button and the score bar as the settings of the reader give them, and the first paint is the final layout (CONVENTIONS §3.13).
With Auto-draw on, the first state of the run holds the first draw, so the server renders the first number too.
A write also puts a copy in `localStorage`, and the `storage` event of the copy gives the change to the other tabs.

The draw when Auto-draw comes on comes from the change of the setting, not from its value (`useGameSettingChange`).
Cache Components holds a route that the reader leaves, and the held route has no subscription.
Thus a change on another page does not draw in the run that the reader left, and that run does not count.
Back starts the run again from its start, with its first draw when Auto-draw is on.

## Vs CPU

Vs CPU in the menu of the header starts the run of a new seed against the CPU at `/vs/<seed>` (see [The seed](#the-seed)).
A second column beside the slots holds the game of the CPU.
The server renders the two columns, so the first paint is the final layout.
The CPU plays the deck of the same seed, so it gets the same numbers in the same order.
It places each number after the player places it, so the player always chooses first.
When the game of the player ends, the CPU plays the rest of its deck.
The higher count of filled slots wins, and the same count is a tie.

The CPU puts each number in the run of empty slots that can take it (`chooseSlot` in `src/utilities/game.ts`).
The CPU difficulty setting gives the rule:

| Level | Rule |
| --- | --- |
| Easy | The middle of the run, whatever the number is. |
| Normal | In proportion to the place of the number in the open range of the run. With no number placed, 500 goes near the middle of the column, and 990 goes near the end. |
| Hard | The slot that gives the best chance that each side of the number has room for the numbers that the rest of the draws put there. |

On average, each level fills more slots than the level below it, and `game.test.ts` holds that order.
The game of the CPU comes from the seed, the count of the draws, and the level only (`playCpu`), so the page keeps no state for it.
A change of the level applies at once, also during a run: the column of the CPU plays the same numbers again at the new level.
After the first placement, a change of the level keeps the run off the leaderboard (see [Leaderboard](#leaderboard)).
The stats keep the score of the player only, and the CPU does not change the game of the player, so the level does not change the stats.

The bar at the bottom has the score of the player above the score of the CPU.
At Easy and Hard, the label of the CPU names its level, such as "CPU (Hard)", so a screenshot shows the level.
At Normal, the label is "CPU".
The bar shows also with Show score off, because it names the columns and gives the result.
When one side wins, each label gets a check before it: the score and the check of the winner are green, the score of the loser is amber, and its check is grey.
A tie makes both scores amber, with no check.
A screen reader hears the result at the end.

## Sign-in

Sign-in is optional, and no page needs a session.
The app takes the same parts as Places: `withAuth` with `gatewayApi` sends `/auth/*` and `/api/*` to the gateway, and the shared pages of `shared/auth` are the sign-in, register, and password pages (`app/(guest)`) and `/verify-email`.
The proxy gates no route.
It sends `/` and `/vs` to a new seed, and it gives the address of the browser to an auth or API request (`forwardClientIp`).

The page of a run reads the session, so the first paint shows the menu items of the reader.
A failure of the gateway shows the reader as signed out, and the run still plays.
After a sign-in, the shared page goes to `/`, which starts a new seed.
The contract with the gateway is in [asgard `.claude/docs/midgard.md`](https://github.com/charliebeckstrand/asgard/blob/main/.claude/docs/midgard.md).

## Stats

Stats in the header menu, above Sign out, opens a dialog with the stats of a signed-in reader, one tab for each mode (Standard and Vs CPU): the runs played, the best and the average score, and a bar chart of the runs on each score from 1 to 20.
The first number always has an empty slot, so no run scores 0.
A switch of tab slides to the next mode.
Mimir, in asgard, keeps the stats (`/api/games/numbers/*`, `src/api/stats-api.ts`).
A reader with no verified email gets a line that asks for the verification, with a Send link button (`VerifyEmailNote`).
The dialog and its bar chart load in idle time after the page, and only for a signed-in reader, so the chart is not in the first code of a run page.

Vs CPU also shows Win %, the share of the vs CPU runs that beat the CPU (`winRate`).
Only a run that sends `beatCpu` counts toward it, so the runs from before 2026-11-16 do not.
Until the first such run, Win % shows a dash.
Standard has no Win %, because a run that fills all 20 slots is rare.

A run counts when it ends in a bust or a win, and when a Reset ends it after its first placement, with its score at that step (`isUnfinished`).
A link to the other mode, Back, or Forward leaves the run, and the run does not count.
The item of the mode of the page in the menu is a Reset, so it counts the run as Reset does.
`useGame` gives an ended run to its `onEnd` in the action, not in an effect, so a held route that shows again does not count its run a second time.
A run counts only for a user with a verified email.
Only the first run of each seed counts in each mode (Charlie, 2026-11-18): a seed always draws the same numbers in the same order, so a later run of it changes no stat and no board.
Mimir keeps the seeds of the counted runs from that day, so a seed played only before then counts once more.
A reader with no session gets no Stats item in the menu.
The menu reads the stats of a verified reader when it opens, so the dialog opens with them.

## Leaderboard

Leaderboard in the header menu opens a dialog with the boards of each day, for each reader.
A tab for each board holds the board of one date, in the order of the menu: Standard for the solo runs, and Vs CPU for the runs that beat the CPU.
Vs CPU has a board for each level of the CPU, and a run that beats the CPU counts on the board of its level (`difficulty` of the result).
A control of the Vs CPU tab picks the level, and the tab opens on the level of the reader.
The dialog opens on Standard.
A vs CPU run that ties or loses, or that a Reset ends, counts in the stats but on no board (`beatCpu` of the result).
A run in which the level changed after the first placement also counts on no board, so a switch to Easy during a run does not put a win on a board.
A run counts on the board of the reader's date.
A board shows the top 10 players by their best score on it, then the reader when they are below them, and the count of players.
A better run on a new seed moves a player up.
Equal scores share a rank.
The boards open on today, and the arrows go to earlier days, but not past today.
A switch of tab slides to the next board.
Mimir keeps the boards (`/api/games/numbers/daily`, `src/api/leaderboard-api.ts`).

The dialog keeps its height while a board loads.
The menu reads the Standard board of today and the Vs CPU board of the level of the reader when it opens, so the dialog opens with its rows.
The dialog reads the same two boards of each day that the arrows go to, so each tab has its rows.
A switch of level reads the board of that level.
Until the rows of a new day arrive, the rows of the last day stay, dimmed.
The answer holds the row of the reader, so the client keeps the boards of each reader apart.
A sign-in keeps the cache of the page, and the boards then read again for the signed-in reader.

Each player shows by the name of their account, or as "Anonymous" when the account has no name, as an account from GitHub or Google does.
Mimir keeps the name that each run sends.
A reader with no name sees a line that tells them how they show.
A reader with no session sees the boards, and a line that asks them to sign in.
A reader with no verified email sees the boards, and a line that asks for the verification, because only the runs of a verified user count.
A Send link button under the line sends the link to verify the email, as Verify email in the menu does (`VerifyEmailNote`).
The boards need no session, so the names on them are public.
A run that counts makes its board read again.

## Deploy

Each push to `main` deploys the app to `numbers.ivoryimage.dev`, through the `numbers` component of [`.do/app.yaml`](../../.do/app.yaml).
The component has `BIFROST_URL` and `APP_SIGNING_KEY`, as Places has.
