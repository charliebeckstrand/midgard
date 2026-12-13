import { defineKata } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, narabi, sen } from '../kiso'

const { cursor, tint } = hannou
const { on, text } = iro
const { size } = ji
const { rounded } = kasane
const { flex } = narabi
const { focus } = sen

export const k = defineKata({
	base: [
		'group relative',
		// Inside a ChatList the row is an `<li>`; drop the list marker.
		'list-none',
		flex.row,
		'w-full',
		dan.gap.scale.sm,
		'p-ring-2',
		rounded.lg,
		...cursor,
		tint.hover,
		// Keyboard focus projects onto the whole item: when the inner select control
		// is focus-visible the ring wraps the entire row, not just the text region.
		// Action controls keep their own ring, so roving into them reads distinctly.
		...focus.within.row,
	],
	slots: {
		select: {
			// The selectable region (title over preview); the component renders it as
			// a link when `href` is set, a `<button>` when `onSelect` is set, and a
			// plain `<span>` otherwise.
			// `actions` sit beside it so a focusable control never nests inside the
			// select button. Its ring is suppressed: the row draws it. The pointer
			// cursor is restated here: a `<button>` resets it over its own box.
			// `z-10` alone (no `relative`) lifts it above the mark: flex
			// items get a stacking context from `z-index` even while
			// `position: static`, and staying static leaves the row as the sole
			// positioned ancestor for the overlay `::after` below. Giving the button
			// `relative` here would make it that pseudo-element's containing block
			// instead, shrinking the overlay down to the button's own `flex-1` box.
			// `items-stretch` restates the default over the `items-center` of the
			// tooltip trigger (the truncation reveal), so each line keeps the width of
			// the column and truncates.
			base: [
				flex.col,
				'items-stretch',
				'min-w-0 flex-1',
				'text-start',
				'outline-none',
				'z-10',
				...cursor,
			],
			// `overlay` stretches the hit area of the select button over the whole
			// `relative` row through a pointer-capturing `::after`. It is the inverse
			// of the overlay in `kasane.layers`, which adds `pointer-events-none` to
			// *stop* this. The button only spans `flex-1`, so without this a press on
			// the padding, the gap, or the actions chrome would not select. Only the
			// link and the `<button>` branch take it: a static `<span>` has nothing
			// to trigger.
			overlay: {
				true: 'after:absolute after:inset-0',
				false: '',
			},
		},
		title: ['truncate', 'font-medium', size.md, ...text.default],
		// On the mark of the current row (`data-marked`), the preview takes the
		// muted rung of the mark. The muted rung of the page misses 4.5:1 on the
		// fill of the mark. See `iro/ramp.ts`.
		preview: ['truncate', size.sm, ...text.muted, ...on.mark.muted],
		// `relative z-10` lifts the action controls above the mark and the
		// select overlay so they stay clickable.
		actions: ['shrink-0', flex.row, 'gap-0.5', 'relative z-10'],
		// Focus projection for the mark: browsers paint the row's own
		// ring beneath the indicator's opaque fill (rings render with the element's
		// own layer, under positioned descendants), so the focused current row
		// re-draws the ring on the indicator itself (the topmost full-row surface).
		indicator: focus.within.indicator,
	},
	defaults: { overlay: false },
})
