# Popovers

`Popover` shares `Menu`'s trigger shape, so it shares one of `Menu`'s findings.

## Methodology

[`popover-mount.bench.tsx`](../popover-mount.bench.tsx) is [`menu-mount.bench.tsx`](../menu-mount.bench.tsx) one component over: fifty closed popovers, mounted and torn down.
A closed popover renders no panel, because `Portal` mounts nothing until it opens, so the rungs price the shell.
Each rung contains the one above it, so a step is what that layer costs across the whole fan-out.

## Fan-out: what a closed popover costs (2026-09-21, a slower container)

A page multiplies the closed popover the way a grid multiplies the closed menu: an info affordance beside every field.
Mean ms for 50, median of three runs.

| Rung | Before | After |
| --- | ---: | ---: |
| 1 · bare buttons | 0.211 | 0.195 |
| 2 · trigger only (no panel to build) | 3.894 | 2.472 |
| 3 · closed popovers (the real thing) | 4.457 | 2.535 |

**A closed popover cost 0.085 ms, which was 21× a bare button.
It now costs 0.047 ms, or 13×.**
Fifty went from 4.5 ms of mount to 2.5 ms, **1.76× faster**.
That puts it level with the closed menu, which reads 0.053 ms per menu in this same container.

**The cause was the same wasted render `Menu` paid.**
`PopoverTrigger` handed floating-ui its node through the ref callback, and `setReference` is a state setter, so every closed popover rendered twice.
That was counted on the component itself, not inferred: ten closed popovers ran `PopoverTrigger` twenty times before the change and ten times after.

The panel-tree step (rung 3 over rung 2) is 0.06 ms across fifty after the change.
That sits inside the run-to-run spread of the rung, so read it as the menu's own 7% finding, not as a figure.

## Optimization log

1. **Reference registered at the first open, not at mount** ([`popover-trigger.tsx`](../../../components/popover/popover-trigger.tsx)).
   Lever 2 of the menu log, transferred.
   `Popover` wires `useClick`, `dismiss`, and `role` exactly as `Menu` does, and its outside-press is armed on `open`, so the trigger has no use for a reference while it is shut.
   It now stashes the node and registers it in a layout effect on the first open.
   A node swap after that open still forwards at once.
   Fifty closed popovers: 4.46 → 2.54 ms, **1.76× faster**.
   The panel still lands at its anchored position, on the first open and on every later one.

**The deferral moves one render; it does not delete it.**
`setReference` is a state setter, so the open now pays the shell re-render the mount used to pay.
That is the `no rows` rung of the re-render table above: 0.103 ms, against 0.038 ms saved for each closed popover.
The trade therefore pays from the third closed popover on a page, and a fan-out of fifty is a wide margin.
A later open costs nothing, because both floating-ui setters compare the node before they set it.
The first-open cost is reasoned from the bench above, not measured on `Popover` itself.

**Not transferred to `Tooltip`.**
`useHover` runs an effect keyed on `elements.domReference`, which binds its listeners to the reference node itself.
Deferring registration there would break the hover close path and the safe-polygon handling, so `TooltipTrigger` needs its reference at mount.

**Not transferred to the color picker.**
`use-color-picker-state.ts` reaches `refs.setReference` through the same shared hook, but its interactions are not the menu's.
It wires no `useClick`: the trigger owns its own toggle, and `useFloatingUi` gives it `useDismiss` with `outsidePress` and `escapeKey` both off.
Its reference is also the `Control` wrapper, not the button.
The deferral would therefore be a new shape rather than a copy, and no rung sizes it yet.
The same holds for `DatePicker`, `Listbox`, and `Combobox`, which register their own references at mount.

## Tooltip surface lifecycle (2026-07-11, this container)

[`tooltip-lifecycle.bench.tsx`](../tooltip-lifecycle.bench.tsx) prices a full rebuild of the tooltip surface against a reposition of a surface that stays mounted.
Mean ms in Chromium.

| Scenario | Mean |
| --- | ---: |
| baseline | ~0.11 |
| mount + unmount | ~1.26 |
| reposition (stays mounted) | ~0.31 |

**A rebuild of the surface subtree costs about 1.15 ms, and that is all `keepMounted` could get back.**
It gets it back only on a full cycle that the exit fade does not already absorb, and each tooltip then keeps a portal node.
That is not worth building.
The bench stays as the reference cost of the surface lifecycle, and as a regression guard on the mount path.
