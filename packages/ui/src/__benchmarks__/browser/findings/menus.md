# Menus

This suite keeps no standings.
`Menu` runs in a browser because jsdom prices two of its paths wrong.

## Methodology

Every probe ([`menu-probe.tsx`](../menu-probe.tsx)) mounts one open dropdown.
It settles three frames, so the engine has placed the panel.
It then hands the bench that menu's trigger, its panel, and its rows.
The rows rove by real focus, so a key goes to the row that has the focus (`keyTarget`): the model the jsdom suite also drives.
Nothing settles a frame inside a timed region, so no sample reads the frame period rather than the work.
The row centers are resolved at mount, so no sample carries the layout read that resolving them needs.

The open bench is the one exception.
It mounts that same `Dropdown` closed, and clicks it open.

- [`menu-keyboard.bench.tsx`](../menu-keyboard.bench.tsx): one `keydown` on the row that has the focus.
  `dispatch only` carries a key no handler acts on, and is the floor to subtract.
  Each row count runs twice, capped and uncapped.
  A capped panel has a real scroller for the roving move to find.
  An uncapped one (the default) has none of its own, but the fit cap of the floating layer gives a panel taller than the space below its trigger a scroller.
  In the bench viewport, only the 8-row uncapped panel has no scroller.
  The typeahead rung fires the buffer's idle reset after each press, on a fake clock, so each press starts from an empty buffer.
  A floor rung prices that clock.

- [`menu-pointer.bench.tsx`](../menu-pointer.bench.tsx): one sweep, which visits every row of the panel once.
  The second scenario repeats the 24-row sweep with a submenu open.
  Each arrival then lies on the course into that panel, so it measures the panel, passes the travel test, and leaves the cursor where it is.

- [`menu-open.bench.tsx`](../menu-open.bench.tsx): one click on a closed menu.
  The timed region is the commit the click drives, from the event to the panel in the DOM.
  It stops there, because the engine places the panel a frame later.
  A second scenario re-renders a panel that is already open, which is what a reposition that changes the placement does.

- [`menu-mount.bench.tsx`](../menu-mount.bench.tsx): fifty closed menus, mounted and torn down.
  Four rungs ladder the shell apart, each containing the one above it, so a step is what that layer costs across the whole fan-out.
  A second scenario mounts one open 24-row panel, plain and with six of its rows as submenus.
  The step over six is what one `MenuSub` costs above the `MenuItem` it replaces.

## Findings (2026-09-22, a third container)

Mean ms per press, and per sweep, in Chromium, median of three runs.
The whole table was measured in one session, on a container slower than the one the 2026-09-21 figures came from, so its rows read against each other only.

| Scenario | 8 rows | 24 rows | 64 rows |
| --- | ---: | ---: | ---: |
| `keydown`, no handler acts | n/a | 0.025 | n/a |
| ArrowDown · uncapped | 0.178 | 0.176 | 0.207 |
| ArrowDown · capped | 0.174 | 0.187 | 0.227 |
| typeahead · one letter | 0.190 | 0.205 | 0.234 |
| pointer sweep · one pass | 0.169 | 0.536 | 1.555 |
| pointer sweep · submenu open | n/a | 0.433 | n/a |

The fake clock that the typeahead rung carries costs 0.003 ms a press.

**The scroll-ancestor walk is a jsdom artifact.**
The jsdom rove rung reads about 1.4 ms per arrow press.
An ablation there puts nine tenths of that on the `getComputedStyle` walk which looks for a scroll container.
Chromium charges 0.18 ms for the whole press, 0.15 ms of it above the dispatch floor.
Giving the walk a scroller to find moves that by 0.02 ms or less.
The jsdom engine resolves style in JavaScript, so it prices the walk far above the browser.
No change is warranted, and `../menu.bench.tsx` now says so where a reader meets the number.

**Typeahead costs about one arrow press.**
Every label starts with the letter, so each press stops at its first candidate and moves the cursor one row.
An earlier version of the rung let the buffer grow by one letter on each iteration, so the match walked a longer query each time.
That is why the 2026-09-21 table read 8 rows as slower than 24.

**The travel test costs less than the move it replaces.**
With a submenu open, an arrival on the course into its panel reads the panel's rect, passes the test, and returns before it moves the cursor.
A 24-row sweep then costs 0.433 ms, against 0.536 ms with no submenu open, where every arrival moves the cursor.
The geometry that replaces a hover timer therefore costs nothing a reader could feel.
An earlier version of the rung sent each arrival to its row's center, which shares the parent row's x. The first arrival failed the test and closed the submenu, so the rung timed a plain sweep, and its 0.327 ms against 0.324 compared a sweep with itself.

## The open: what a click costs (2026-09-21, a slower container)

This is the path a reader waits on, and it had no rung until now.
Mean ms for one open, median of three runs.

**This table comes from a different container from the tables above and below, and that container is slower.**
The closed-menu fan-out rung reads 1.953 ms there and 2.872 ms here.
Read rows inside one table against each other, never across the two.

| Rung | Median | Above the floor | Per row |
| --- | ---: | ---: | ---: |
| never opened (the floor) | 0.313 | n/a | n/a |
| open · empty panel | 2.960 | 2.647 | n/a |
| open · 8 rows | 3.593 | 3.280 | 0.079 |
| open · 24 rows | 5.137 | 4.824 | 0.091 |
| open · 64 rows | 8.917 | 8.604 | 0.093 |

**Read every figure below as an upper bound on the open alone.**
The floor tears down a closed tree, while each rung above it tears down what the open built.
A closed floor cannot subtract an open teardown, so the step is the open plus that teardown.
The shares and the shape hold; the absolute milliseconds run high by whatever the teardown costs.

**The shell is the open, not the rows.**
An empty panel costs 2.65 ms above the floor.
That is the portal, the positioned wrapper, the animated surface, the `Density`, and the viewport, with nothing in it.
A 24-row panel costs 4.82 ms, and 55% of that is the shell.
Even at 64 rows the shell is 31%.

**A row costs about 0.09 ms.**
Eight rows read 0.079 ms each and sixty-four read 0.093, so the panel is very nearly linear in its row count.
These rows carry a `MenuLabel` and nothing else.
A row with an icon costs the rung of [`icons.md`](icons.md) on top.

Holding the panel open is a different order of cost.
Mean ms for one re-render of an open panel, median of three runs.

| Scenario | Median |
| --- | ---: |
| no rows (what a reposition rebuilds) | 0.103 |
| 24 rows | 0.176 |

**A reposition costs 0.103 ms.**
It re-renders `Menu`, `MenuTrigger`, `MenuContent`, `FloatingSurface`, and `PopoverPanel`.
The rows keep their element identity and stand, so the 24-row figure is the upper bound a change that reached them would pay.
A panel that repositions for a whole second of scrolling therefore spends about 6 ms, against 4.8 ms to open once.

**The `cn` memo miss on the panel classes costs nothing a reader could feel.**
`cn` memoizes only string, boolean, and nullish arguments, so `PopoverPanel`'s array bundles take an un-memoized merge on every render.
Priced directly, that call costs 1.01 µs where a pre-flattened string costs 0.25 µs.
The saving is 0.77 µs.

The call count is the rest of the answer, and it was counted rather than assumed.
An open of a 24-row panel makes two such calls, and a re-render makes one.
Pre-flattening the bundles would therefore take 0.03% off an open and 0.7% off a reposition.
The worst shape in the component is a `MenuDescription` on every row, whose recipe value is an array as well: twenty-four rows make 26 calls, which is 0.020 ms of a 4.8 ms open, or 0.4%.

**No change is warranted.**
The saving is two orders of magnitude below the run-to-run spread of the rung it would land in, so no bench in this suite could show it.
The `cn` doccomment's ~13% figure is a ten-thousand-row grid, where the call runs once per row per render.
A panel is one element, and the arithmetic does not carry across.

## Where the empty shell goes (2026-09-22, a slower container)

The open table above leaves 2.65 ms on an empty panel and names no layer.
[`menu-shell.bench.tsx`](../menu-shell.bench.tsx) ablates it.
Every rung mounts one empty open surface and tears it down, so a step is what that layer costs on one open.
Mean ms, median of three runs.
These tables predate the gate in the next section, so the static and dropdown rungs still carry the overflow watch.

| Rung | Median | Step |
| --- | ---: | ---: |
| 1 · plain div | 0.106 | n/a |
| 2 · motion.div | 0.229 | 0.123 |
| 3 · AnimatePresence + motion.div | 0.258 | 0.030 |
| 4 · PopoverPanel | 0.252 | n/a |
| 5 · static menu (no portal, no positioning) | 0.744 | 0.493 |
| 6 · open dropdown (the real thing) | 1.800 | 1.056 |

**The floating layer is 62% of the shell.**
It costs 1.06 ms of the 1.69 ms an open dropdown spends above a plain div.
`static menu` is the ablation the library already ships: `MenuContent` gates the portal on `isStatic`, so that rung builds the same panel with no portal, no positioned wrapper, and no `autoUpdate`.

**`PopoverPanel`'s own hooks are free.**
The roving handler, the scroll-within helper, and the autofocus effect do not separate from the rung below them.
Its cost is the `motion.div`, at 0.123 ms, and `AnimatePresence` at 0.030.
Motion was the first suspect and it is 9% of the shell.

Most of the floating layer is the engine, not the wrapper.
These rungs read floating-ui directly, against a plain `div`, so nothing of this package is in them.

| Rung | Median | Step |
| --- | ---: | ---: |
| 1 · button + plain div | 0.104 | n/a |
| 2 · useFloating, no autoUpdate | 0.389 | 0.285 |
| 3 · useFloating + autoUpdate | 0.600 | 0.211 |
| 4 · + FloatingPortal | 0.749 | 0.149 |

**`autoUpdate` costs 0.211 ms, which is 12% of the whole shell.**
The default options start a `ResizeObserver` on both elements and an `IntersectionObserver` for the layout-shift watch, and they walk the scroll ancestors.
The positioning pass and its middleware cost 0.285, and `FloatingPortal` 0.149.
Those three are 0.645 of the 1.056, so the rest (about 0.41) is `FloatingSurface`, `Portal`, and `MenuTrigger`.

The other 25% is `MenuContent`.
Split at the `Menu` root:

| Rung | Median | Step |
| --- | ---: | ---: |
| 1 · Menu root only (no panel to build) | 0.183 | n/a |
| 2 · + MenuContent, static | 0.754 | 0.571 |

The root's whole hook tree is 0.077 ms above a plain div, so `MenuContent` is 0.571 of it.
`PopoverPanel` accounts for 0.146.
One hook accounts for most of the rest.

| Rung | Median | Step |
| --- | ---: | ---: |
| 1 · plain div | 0.099 | n/a |
| 2 · + useScrollOverflow | 0.233 | 0.134 |
| 3 · + Density around it | 0.222 | n/a |

**`Density` is free.
The overflow watch is not.**
`useScrollOverflow` reads `scrollTop`, `clientHeight`, and `scrollHeight` the moment its ref attaches, which forces style and layout on a node the browser has just inserted.
It then starts a `ResizeObserver` over the node **and each of its children**, a `MutationObserver`, and a scroll listener.

That per-child `observe` makes the watch scale with the row count, so it lands in the open table's per-row figure as well.

| Rung | Median | Watch |
| --- | ---: | ---: |
| 24 rows · plain | 0.189 | n/a |
| 24 rows · watched | 0.938 | 0.749 |
| 64 rows · plain | 0.325 | n/a |
| 64 rows · watched | 1.919 | 1.594 |

**The overflow watch reads as about a third of what a row costs to open.**
It runs 0.031 ms per row at 24 rows and 0.025 at 64, against the 0.09 ms the open table charges for a whole row.
On a 24-row menu it is 0.75 ms of rows plus its own 0.13 ms.
This is a mount-bench figure, and it overstates the open path; the correction follows below.

**On the default menu it can never fire.**
`capped` defaults to `false`, and an uncapped viewport carries no `max-h`, so it grows with its content.
Measured directly, and pinned by [`menu-scroll-overflow.test.tsx`](../../../__tests__/browser/menu-scroll-overflow.test.tsx): at 8, 24, and 64 rows an uncapped viewport reads `clientHeight === scrollHeight`, and neither overflow attribute is ever stamped.
Only a capped panel overflows, at any size.
The watch therefore starts a `ResizeObserver` per row, a `MutationObserver`, and a forced layout read, to maintain two attributes that cannot change.

**The mount bench overprices the watch, and most of the gap is deferred layout.**
The watched arm reads `clientHeight` as its ref attaches, which forces a layout the plain arm never triggers before its teardown.
Force the same layout on both arms, and the gap collapses.
The 24-row gap falls from 0.749 ms to 0.028, and the 64-row gap from 1.594 to 0.068.
What the gate removes is the observer setup and one forced read, not a per-row layout pass.
The layout itself is work the panel owes at paint either way.

## Gating the overflow watch (2026-09-22, this container)

The watch is now gated on `capped`.
Since lever 6, [`MenuViewport`](../../../components/menu/menu-viewport.tsx) reads that flag through `useMenuCapped` and passes it to the hook as `enabled`, and the flag is what emits the `max-h`.
An uncapped viewport's ref therefore attaches and does nothing, so the default menu wires no observer it can never use.

The open path was measured before and after, back to back in this session.
The prior file was restored and re-run, rather than compared against a figure from an earlier hour.
Mean ms for one open, median of three runs.

| Open | Before | After |
| --- | ---: | ---: |
| empty panel | 3.182 | 3.214 |
| 8 rows | 4.156 | 4.185 |
| 24 rows | 5.843 | 5.778 |
| 64 rows | 10.183 | 9.667 |

**These medians read at the noise floor.**
Each rung tears down what the open built, and the container drifts run to run, so the teardown and the drift swamp the saving.
The 24-row and 64-row rungs move the right way; the empty and 8-row rungs do not.

A tighter ablation toggles the ref in one process, so no cross-run drift enters and the empty shell is torn down the same way on both arms.
It reads the open commit directly.
Mean ms, median of five runs.

| Open commit | Wired | Gated |
| --- | ---: | ---: |
| 24 rows | 4.690 | 4.474 |
| 64 rows | 8.931 | 8.706 |

**The gate saves about 0.22 ms of the open commit at both sizes, or 4.6% at 24 rows.**
That is the forced read and the observer setup, removed from the synchronous region a click handler blocks on.
The layout the watched arm forced still runs at paint, so the saving is the duplication, not a whole reflow.

**The mount bench projected 0.88 ms, or 18% of a 24-row open, and that figure does not survive the reflow control.**
The projection counted deferred layout as removed work.
The real open-commit win is small.
The change lands on two counts even so.
The first is the measured saving.
The second is a dead watch struck from the default root panel, with the lifetime `ResizeObserver` callbacks this suite never priced.

`MenuSub` now takes the same gate, and the gate itself moved into the hook as an `enabled` option (`use-scroll-overflow.ts`, since deleted).
**That half is unmeasured, and no figure above stands in for it.**
No bench in this suite opens a submenu: [`menu-mount.bench.tsx`](../menu-mount.bench.tsx) prices a *closed* submenu row, and [`menu-pointer.bench.tsx`](../menu-pointer.bench.tsx) sweeps with one *already* open.
The mount bench is the wrong instrument besides.
The reflow control above collapsed its 24-row gap from 0.749 ms to 0.028, so a figure quoted from it here would repeat the error this section corrects.

The submenu gate therefore lands on the dead work alone.
The invariant holds verbatim: `MenuSub` renders the same `MenuViewport`, which reads the same `capped`.
`FloatingSurface` mounts the panel per open through `Portal`, so the watch was set up on every submenu open, to hold two attributes that cannot change.

The submenu's teardown was a separate defect, and it closed first.
`MenuSub` wrapped the hook's ref in a callback that discarded the return, so React held no ref cleanup and the observers outlived every closed panel.
[#1171](https://github.com/charliebeckstrand/midgard/pull/1171) composed the two refs, and the watch now stops on detach.

## Fan-out: what a closed menu costs (2026-09-21, this container)

A grid puts a filter menu on every column and an action menu on every row.
The closed menu is therefore the one a page multiplies.
Mean ms for 50, median of three runs.

| Rung | Before | After | Step after | Per menu |
| --- | ---: | ---: | ---: | ---: |
| 1 · bare buttons | 0.151 | 0.152 | n/a | n/a |
| 2 · useMenuRoot only | 0.939 | 0.937 | 0.785 | 0.0157 |
| 3 · trigger only (no panel to build) | 3.127 | 1.768 | 0.831 | 0.0166 |
| 4 · closed menus (the real thing) | 3.347 | 1.953 | 0.185 | 0.0037 |

**A closed menu cost 0.064 ms, which was 22× a bare button.
It now costs 0.036 ms, or 13×.**
Fifty went from 3.3 ms of mount to 2.0 ms.
This one was never a jsdom artifact.
The jsdom suite read the same fan-out at 10× a bare button and the browser read 22×, so jsdom understated it.

**Two thirds of the original figure was `MenuTrigger`, and most of that was one wasted render.**
`setReference` is a state setter, and the ref callback called it during the commit, so every closed menu rendered twice.
That was counted on the component itself rather than inferred: `MenuTrigger` ran twice per closed menu before the change and once after.
Lever 2 below is the fix.

**The panel tree the portal discards is the smallest term, at 7%.**
`MenuContent` and `FloatingSurface` build a viewport, a `Density`, and a `PopoverPanel` on every render, for a portal that renders none of them.
Gating that construction would save about 0.004 ms per menu.
That sits inside the run-to-run spread of the rung, so it is not worth the branch.

What remains is the price of wiring floating-ui to a trigger.
A page still pays it per menu, whether or not a reader opens one.
The trigger and the hook tree are now the two largest terms, at 0.0166 and 0.0157 ms.
Reaching the hook tree means deferring the whole machinery to the first open, which is an architectural change to how `Menu` splits.
It would need `useClick`'s trigger behavior reproduced on the closed path, against a delicate keyboard model, for about another 0.016 ms per menu.

## Submenu rows: the other multiplier (2026-09-21, this container)

A submenu row lives inside the panel, so a menu pays for it on every open rather than once at mount.
It carries a floating surface of its own.
Mean ms for one open 24-row panel, median of three runs.

| Scenario | Before | After |
| --- | ---: | ---: |
| plain rows | 3.932 | 3.899 |
| 6 of them submenus | 4.886 | 4.443 |
| **cost of one `MenuSub`** | **0.159** | **0.091** |

**A `MenuSub` cost 0.159 ms above the `MenuItem` it replaces, and now costs 0.091 ms.**
It rendered twice for the same reason the root trigger did, and lever 3 below is the same fix one level down.
An open menu carrying six of them saves 0.44 ms per open.

What is left is a whole `useFloatingUi`, a `MenuPointerLevel`, three `useId` calls, and a closed floating surface.
The `useScrollOverflow` this once listed left the closed row with lever 6, which moved it into `MenuViewport`: a component the shut panel never renders.
That is per row, while the submenu is shut.
That is two and a half times what a closed root menu costs.

## Optimization log

1. **Element-addressed pointer cursor** ([`menu-pointer-level.tsx`](../../../components/menu/menu-pointer-level.tsx), `setVirtualActiveElement` in `use-a11y-roving.ts`, since deleted: #4000 moved the dropdown rows to real focus).
   An arrival used to read the panel's whole item list back out.
   It then found the row's index in that list, and `setVirtualActive` scanned the list twice more.
   That is three linear passes to move one attribute the event had already named.
   The arrival now addresses its row directly.
   Per move: 0.018 → 0.013 ms at 8 rows, 0.022 → 0.014 at 24, 0.031 → 0.014 at 64.
   The sweep is therefore flat in the row count, where it used to grow.
   One pass at 64 rows: 1.99 → 0.90 ms, **2.20× faster**.
   Both halves were measured against this bench as it now stands.
   The prior file was restored and re-run, rather than compared against a figure from an earlier session.

2. **Reference registered at the first open, not at mount** ([`menu-trigger.tsx`](../../../components/menu/menu-trigger.tsx)).
   The trigger handed floating-ui its node through the ref callback, which calls a state setter, so every closed menu on a page rendered twice.
   It now stashes the node and registers it in a layout effect on the first open.
   Positioning, `autoUpdate`, the escape layer, and outside-press all begin there anyway.
   A node swap after that first open still forwards at once.
   Fifty closed menus: 3.35 → 1.95 ms, **1.71× faster**, and `MenuTrigger` runs once per closed menu instead of twice.
   Open latency was unchanged at 0.71 ms for a toggle read back to a placed panel, measured both ways on the same probe.
   That probe was a one-off in [#1168](https://github.com/charliebeckstrand/midgard/pull/1168), and the suite does not keep it: [`menu-open.bench.tsx`](../menu-open.bench.tsx) stops at the commit, before placement, so no rung here reproduces the figure.

3. **The same deferral on `MenuSub`** ([`menu-sub.tsx`](../../../components/menu/menu-sub.tsx)).
   A submenu row registered its own trigger with the engine at mount.
   Every one of them therefore rendered twice, inside a panel that had just opened.
   It now stashes the node and registers it on the submenu's first open, exactly as lever 2 does for the root.
   One `MenuSub`: 0.159 → 0.091 ms, **1.75× faster**, and a panel with six of them opens 0.44 ms sooner.

4. **The overflow watch gated on `capped`** ([`menu-content.tsx`](../../../components/menu/menu-content.tsx)).
   The watch attached to the viewport on every open, and observed the node and each row, to hold two edge attributes.
   On the uncapped default it can never fire: the viewport carries no `max-h`, so it never overflows.
   It now attaches only while `capped`, and [`menu-scroll-overflow.test.tsx`](../../../__tests__/browser/menu-scroll-overflow.test.tsx) pins that invariant.
   One open commit: 0.22 ms saved at 24 rows, measured wired against gated in one process.
   That is the modest end of a change made for its correctness: see `Gating the overflow watch` above for why the earlier projection was larger.
   `MenuSub` kept the same dead watch until lever 5.
   Its teardown closed separately, in [#1171](https://github.com/charliebeckstrand/midgard/pull/1171).

5. **The gate moved into the hook, and `MenuSub` took it** (`use-scroll-overflow.ts`, since deleted, [`menu-sub.tsx`](../../../components/menu/menu-sub.tsx)).
   Lever 4 gated `MenuContent` with a ternary at the ref.
   `useScrollOverflow` now takes an `enabled` option, and both menu call sites state the gate once, where the hook is called.
   `MenuSub` read the same `capped` and rendered the same capped viewport, so it wired the same dead watch on every submenu open.
   **Unmeasured.**
   No bench in this suite opens a submenu, and the mount bench overprices this class of change: see `Gating the overflow watch` above.

6. **The viewport extracted, and the gate with it** ([`menu-viewport.tsx`](../../../components/menu/menu-viewport.tsx)).
   Levers 4 and 5 left both panels stating the same three decisions: the `data-slot` anchor, `k.viewport({ density, capped })`, and the gated watch.
   `MenuViewport` now owns all three, and `MenuContent` and `MenuSub` render it.
   **No perf claim for an open.**
   The work per open is unchanged.
   A closed `MenuSub` row no longer calls `useScrollOverflow`, because the hook moved into a component that the shut panel never renders; that saving is unmeasured.
   What changes otherwise is that one place states the gate, where two did.

7. **The overflow watch deleted** ([`menu-viewport.tsx`](../../../components/menu/menu-viewport.tsx), [`fade.ts`](../../../core/scroll/fade.ts)).
   The viewport now takes the `scroll-fade-block` utility, which scroll-driven animations draw with no script, as the rail does on the inline axis.
   `useScrollOverflow`, its gate, and its two edge attributes are gone.
   A capped or floating panel opened one scroll listener, one `ResizeObserver` with one `observe` call for the node and for each row, one `MutationObserver`, and a forced layout read.
   Now it opens none of them.
   The viewport and per-row scenarios of [`menu-shell.bench.tsx`](../menu-shell.bench.tsx) priced that watch, so they went with it.
   The tables above that name the watch are the record of that time.
   Firefox, and Safari before 26, show no menu fade.
