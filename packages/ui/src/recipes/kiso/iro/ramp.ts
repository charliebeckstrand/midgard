/**
 * Iro ramp: the `[light, dark]` pairs of iro, light value first and the
 * `dark:`-prefixed value second: the foreground shades of the page surface and
 * the wash, and the `match` wash behind a search match. The values are full
 * class literals, because Tailwind's scanner sees only literals. `onSurface`
 * takes the text of the bare palette entries (`palette.ts`), `strong` is the
 * max-emphasis neutral, and `onWash.muted` is the least-emphatic rung that
 * clears the text floor on the wash.
 *
 * The `__tests__/recipes/contrast.test.ts` guard re-derives every rung's
 * contrast from Tailwind's own theme and asserts it clears its floor in both
 * modes. Edit a shade here and the guard proves it still clears.
 *
 * Layer: kiso · Concern: color ramp
 */

import { palette } from './palette'

/**
 * Foreground on the page / card surface (white · zinc-900): the text of a bare
 * entry of the palette, as a `[light, dark]` pair. It clears AA (4.5:1) on its
 * own surface, and the semantic intent bundle reads it. The neutral washes are
 * a different ground with their own rung: `onWash.muted` below.
 */
export const onSurface = Object.fromEntries(
	Object.entries(palette.bare).map(([color, value]) => [color, value.split(' ')]),
) as Record<keyof typeof palette.bare, [light: string, dark: string]>

/** Max-emphasis neutral foreground: the `default` intent and the `bare` zinc hover. */
export const strong: [light: string, dark: string] = ['text-zinc-950', 'dark:text-white']

/**
 * The ink of muted prose inside a glass parent: the `strong` pair, keyed on
 * the glass marker. A glass surface has a clear fill, so the content behind it
 * is the ground of its text. Over busy content, no ink clears a fixed ratio
 * there, and `strong` is the ink that comes nearest. Thus muted prose, such as
 * a description, a caption, or `Text` with the `muted` tone, adds this pair
 * after its muted rung, and size keeps the hierarchy.
 *
 * A muted rung that marks a state does not add it: an unselected tab, a
 * placeholder, or a closed disclosure. On glass, that ink would be equal to the
 * ink of the other state, and the state would not show.
 *
 * `group-data-glass/glass` compiles to `.group\/glass[data-glass] *`, the
 * marker of `hannou.tint.glass`. Each glass surface sets it: the Popover panel,
 * `PopoverContent`, the Tooltip, the picker popovers, and the modal panel. The
 * `strong` pair clears its floor on the page in each mode
 * (`__tests__/recipes/contrast.test.ts`).
 */
export const onGlass: [light: string, dark: string] = [
	'group-data-glass/glass:text-zinc-950',
	'dark:group-data-glass/glass:text-white',
]

/**
 * Foregrounds for the neutral wash: the translucent zinc/white overlay a row,
 * track, or item sits on when it is hovered, roved, or otherwise picked out.
 * Keyed by purpose, like `intent`, since what varies here is emphasis rather
 * than hue; `muted` is the only rung so far.
 *
 * `wash`, not `tint`: the text of a soft Badge or Button sits on the *chromatic*
 * 15% soft fill. Its zinc rung (`text-zinc-800`, 12.36:1 here) is darker than
 * this ground asks for. Two different grounds, so two names.
 *
 * One rung spans both neutral washes, which differ only in dark:
 * `omote.bg.tint` (`bg-zinc-950/5` · `dark:bg-white/10`) and `hannou.tint` /
 * `hannou.active` (`bg-zinc-950/5` · `dark:bg-white/5`). Dark's harder case is
 * the heavier overlay, since a lighter ground costs light ink contrast.
 * `zinc-400` already clears it at 5.07:1 over `dark:bg-white/10` on `zinc-900`.
 *
 * Light is what forced the fork. `muted` is the `onSurface` zinc rung, tuned
 * for the page / card surface. On the wash `bg-zinc-950/5` composites to
 * `#f3f3f3`, where `zinc-500` measures 4.34:1 and misses the 4.5:1 text floor
 * (WCAG 1.4.3). `zinc-600` clears it at 6.95:1 and is the least-emphatic rung
 * that does, so the step to `strong` survives. Legal on the page surface too
 * (7.73:1), which is why `kata/list` inks one rung across every row variant.
 *
 * Two paths deliberately not taken. Raising `muted` itself to `zinc-600` would
 * delete this fork, but many recipes read `muted`. `zinc-500` is the
 * correct least-emphatic rung *for the page*: a design call, not an
 * engineering one. And chromatic rungs here would have no consumer to size
 * them against. When a *chromatic* ink first lands on this wash, it joins here
 * as a color-keyed sibling (`onWash.palette`).
 *
 * `__tests__/recipes/contrast.test.ts` measures this rung against the wash for
 * every kata registered in `TINT_CONSUMERS`. That registry reconciles on every
 * spelling that reaches a wash: `bg.tint` for the opaque fill, `hannou.tint` /
 * `hannou.active` / the item group (`kumi/item`) for the interaction ones. Each entry names
 * the ground its inks land on, so the two grounds are measured apart where dark
 * parts them.
 */
export const onWash = {
	muted: ['text-zinc-600', 'dark:text-zinc-400'] as [light: string, dark: string],
} as const

/**
 * Foregrounds for the default fill of a Mark (`kata/mark`: `bg-zinc-200` ·
 * `dark:bg-zinc-700`). The mark is an opaque fill, darker than the wash in
 * each mode, so it is a third ground with its own rung. `muted` is the least
 * emphatic rung that clears the text floor on it: `zinc-600` at 6.10:1 in
 * light and `zinc-300` at 7.07:1 in dark. The `muted` rung of the page
 * (`zinc-500` · `zinc-400`) measures 3.81:1 and 3.98:1 there. In light,
 * `zinc-500` clears 4.5:1 only on a near-white fill, which does not show on
 * the page. Thus the ink changes and the fill stays.
 *
 * The rung applies only under `data-marked`, as `hannou.fg.marked` does. A
 * label of the marked item gets `data-marked` from `useMarkLabel`. Thus its
 * ink splits at the edge of a mark that travels. Off the mark, the label keeps
 * its own muted rung.
 * `__tests__/recipes/contrast.test.ts` measures the rung on the fill of the
 * mark.
 */
export const onMark = {
	muted: ['data-marked:text-zinc-600', 'dark:data-marked:text-zinc-300'] as [
		light: string,
		dark: string,
	],
} as const

/**
 * The wash behind a search match in text: a JsonTree match and a marked run in a
 * Grid cell, so a match reads the same in each. It is a wash, not a fill, so
 * the text keeps its own ink. Forced colors remove it, so a reader also takes
 * `sen.forced.highlight`.
 */
export const match: [light: string, dark: string] = ['bg-amber-100/60', 'dark:bg-amber-500/15']
