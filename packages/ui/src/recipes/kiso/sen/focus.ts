/**
 * Sen focus: how an element signals keyboard focus. Each named shape covers
 * one pattern that the library uses:
 *
 *   - `ring`      outset CSS outline + transparent offset gap. Renders as one
 *                 crisp stroke along the radius (unlike two stacked ring
 *                 shadows, which leave an anti-aliased seam at the corners).
 *                 The offset gap exposes the surface behind. The stroke reads
 *                 against the element's own fill even when the fill IS the
 *                 accent color. That covers a solid button, a selected day,
 *                 an arbitrary-color swatch.
 *   - `virtual`   the `ring` stroke without its `:focus-visible` gate, for
 *                 virtual-highlight models (the date picker grid) where the
 *                 marked element never holds DOM focus
 *   - `inset`     inset ring, for controls whose fill is already the surface
 *                 (inputs, in-chrome controls) or whose box can't carry an
 *                 outset stroke (bordered, inline). Forced colors remove
 *                 the ring, which is a box-shadow, so under forced colors
 *                 an inset outline shows the focus
 *   - `overlay`   the `inset` ring on an `::after` box over the content,
 *                 for a box whose content reaches its edge, such as the
 *                 drawing of a chart. An inset ring is a box-shadow, so it
 *                 paints under the content, and a positioned child, such as
 *                 a grid line at the edge, breaks it. The host is `relative`
 *   - `outline`   2 px outline on a `:has(:focus-visible)` wrapper,
 *                 swapped to an inset border inside scrollable ancestors,
 *                 which clip an outset outline
 *   - `within`    inset ring on a box whose child control has the focus,
 *                 such as a row with an affix, for a control that cannot
 *                 draw its own ring around its neighbors
 *   - `indicator` background-paint marker on `::after`, in the focus-ring
 *                 color, for a focused tab. On the current tab, it paints
 *                 over the selection bar, so the current tab also shows
 *                 focus.
 *   - `parent`    the `ring` stroke on a part whose parent has the focus
 *   - `inner`     2 px outline inside the box, for a box that scrolls or
 *                 that a clipping ancestor holds, such as a tab panel. An
 *                 outline paints over the content, and it stays on the box
 *                 when the content scrolls
 *   - `cursor`    the outline of the keyboard cursor of a list: `row`, the
 *                 `inner` outline of the focused row, and `mark`, the outline
 *                 of the cursor mark on the roved row (`data-active`) of a
 *                 list that keeps the focus on its input
 *   - `lifted`    z-shift + shadow for a picked-up element, plus the violet
 *                 accent that reads against the panel backdrop. Split into
 *                 `raise`, its forced-colors `mark`, and one entry per
 *                 indicator shape, because the host that lifts is not
 *                 always the host that takes focus. A reorderable List row
 *                 raises the `<li>` but seats the Tab stop on its content
 *                 area when that content is activatable.
 *                 Tailwind extracts whole class names, so the accent cannot be
 *                 interpolated into a shape. Stating both here is what keeps
 *                 one edit enough to change it everywhere. Forced colors
 *                 remove the shadow and force the accent, so under forced
 *                 colors a lift draws a 4 px outline, twice the width of a
 *                 focus outline.
 *
 * Each shape whose ring sits on the element that paints it, or on a box
 * around that element, also sets `--focus-offset` on that painter while the
 * ring shows: the offset of the ring, as the `outline-offset` of a 2 px ring.
 * The focus ring that travels for a key that roves the focus in one widget
 * (`primitives/mark/mark-focus.ts`) reads it to find the painter and the box
 * of its ring. While that ring travels to a painter, the painter has
 * `data-focus-arriving`, and its own ring is clear, so one ring shows at each
 * moment. A shape with no offset, such as `virtual`, moves no DOM focus, so
 * its ring does not travel.
 *
 * Focus is the `focus-600` color on light and `focus-500` on dark. A part
 * that paints its own focus, such as the resize grip (`grip.ts`) and the range
 * thumb (`ring.thumb`), uses the same pair. The two colors are blue-600 and
 * blue-500, the two colors of the preset of the Focus setting of the reader,
 * or a color of the app (`core/focus`). Blue-600 on dark is below 3:1 against a dark popover
 * (2.97:1), a dark field (2.96:1), and a dark soft fill. Blue-500 clears 3:1
 * against each of them (WCAG 1.4.11).
 *
 * Each painter also takes `focus-hue` while its ring shows. With the `halo`
 * Focus setting, the class turns the hue of the two colors on that painter
 * and on its `::after` (`core/focus/base.ts`). With another setting, it does
 * nothing.
 *
 * Layer: kiso · Concern: focus indicators
 */

import { mode } from '../../../core/recipe'
import { forced } from './forced'

/** The `inner` outline: 2 px inside the box, behind the `focus-visible` gate. */
const inner = [
	'focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2',
	...mode('focus-visible:outline-focus-600', 'dark:focus-visible:outline-focus-500'),
	'focus-visible:[--focus-offset:-2px] focus-visible:data-focus-arriving:outline-transparent',
	'focus-visible:focus-hue',
]

/**
 * The forced-colors mark of a lift: a 4 px `Highlight` outline inside the box.
 * Forced colors remove the shadow of the raise and force the violet accent to
 * the focus color, so without the mark a lifted host looks the same as a
 * focused host. The outline is twice the width of a focus outline. It stays
 * inside the box, so a list that clips its rows does not cut it.
 */
const liftMark = [
	'forced-colors:outline-solid forced-colors:outline-4',
	'forced-colors:-outline-offset-4 forced-colors:outline-[Highlight]',
]

export const focus = {
	ring: [
		// CSS outline, not a box-shadow ring: one crisp stroke along the radius.
		// `outline-offset` opens a transparent gap exposing the surface behind;
		// the stroke reads against the element's fill even when the fill IS the
		// accent color.
		'focus-visible:outline-2 focus-visible:outline-offset-2',
		...mode('focus-visible:outline-focus-600', 'dark:focus-visible:outline-focus-500'),
		'focus-visible:[--focus-offset:2px] focus-visible:data-focus-arriving:outline-transparent',
		'focus-visible:focus-hue',
	],
	// `outline-solid` evicts `inset`'s ungated `outline-none` in
	// tailwind-merge (same outline-style group) when both land on one
	// element, e.g. a plain Button day cell; without it the stroke never
	// renders.
	// The ring has no gate, so a resting forced-colors outline of the same
	// element (`sen.forced.outline` on a solid or a soft Button day cell)
	// outranks its width. The ring repeats its width behind the same gate.
	virtual: [
		'outline-solid outline-2 outline-offset-2',
		...mode('outline-focus-600', 'dark:outline-focus-500'),
		'focus-hue',
		'forced-colors:outline-2',
	],
	inset: [
		'outline-none',
		'focus-visible:ring-2 ring-inset',
		...mode('focus-visible:ring-focus-600', 'dark:focus-visible:ring-focus-500'),
		'focus-visible:[--focus-offset:-2px] focus-visible:data-focus-arriving:ring-transparent',
		'focus-visible:focus-hue',
		// The variants keep the fallback out of the tailwind-merge group of `outline-none`.
		...forced.ring.inset,
	],
	/**
	 * The `inset` ring, drawn by an `::after` box that covers the host. The box
	 * comes after the content, so it paints over a positioned child that fills
	 * the host. It takes the radius of the host, and it takes no pointer. Forced
	 * colors remove the ring, so an inset outline of the same box shows the focus
	 * there.
	 */
	overlay: [
		'outline-none',
		'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-inset',
		'focus-visible:after:ring-2',
		...mode('focus-visible:after:ring-focus-600', 'dark:focus-visible:after:ring-focus-500'),
		'focus-visible:[--focus-offset:-2px] focus-visible:data-focus-arriving:after:ring-transparent',
		'focus-visible:focus-hue',
		'forced-colors:focus-visible:after:outline-solid forced-colors:focus-visible:after:outline-2',
		'forced-colors:focus-visible:after:-outline-offset-2 forced-colors:focus-visible:after:outline-[Highlight]',
	],
	outline: [
		'has-focus-visible:outline-2 has-focus-visible:outline-offset-2',
		...mode('has-focus-visible:outline-focus-600', 'dark:has-focus-visible:outline-focus-500'),
		'has-focus-visible:[--focus-offset:2px] has-focus-visible:data-focus-arriving:outline-transparent',
		'has-focus-visible:focus-hue',
		/** Swaps to a 2 px border inside `[data-scroll-region]` ancestors, where `overflow-y-auto` clips an outset outline. */
		'[[data-scroll-region]_&]:has-focus-visible:outline-none [[data-scroll-region]_&]:has-focus-visible:border-2',
		...mode(
			'[[data-scroll-region]_&]:has-focus-visible:border-focus-600',
			'dark:[[data-scroll-region]_&]:has-focus-visible:border-focus-500',
		),
		'[[data-scroll-region]_&]:has-focus-visible:[--focus-offset:-2px]',
		'[[data-scroll-region]_&]:has-focus-visible:data-focus-arriving:border-transparent',
	],
	indicator: [
		...mode('focus-visible:after:bg-focus-600', 'dark:focus-visible:after:bg-focus-500'),
		'focus-visible:focus-hue',
	],
	/**
	 * The `ring` stroke on a part whose parent has the keyboard focus. The `…`
	 * mark of a hidden breadcrumb crumb draws it, because the mark stands in
	 * for its link on the line.
	 */
	parent: [
		'[:focus-visible>&]:outline-2 [:focus-visible>&]:outline-offset-2',
		...mode('[:focus-visible>&]:outline-focus-600', 'dark:[:focus-visible>&]:outline-focus-500'),
		'[:focus-visible>&]:focus-hue',
	],
	/**
	 * A 2 px outline inside the box. An outline paints over the content, and it
	 * does not move when the content of the box scrolls. It stays inside the box,
	 * so an ancestor that clips its overflow does not cut it. Forced colors keep
	 * an outline, so it needs no fallback.
	 */
	inner,
	/**
	 * The keyboard cursor of a list. The wash of a roved row is about 1.1:1
	 * against the panel, so the wash alone is not a visible focus (WCAG 2.4.7,
	 * 1.4.11). The cursor is an outline inside the row, so a list that clips its
	 * rows does not cut it.
	 */
	cursor: {
		/** The focused row of a list that roves by real focus, such as a menu. */
		row: inner,
		/**
		 * The roved row of a list that roves with `aria-activedescendant`: the
		 * cursor mark (`useMarkCursor`) paints it, and travels to the next row.
		 */
		mark: [
			'outline-solid outline-2 -outline-offset-2',
			...mode('outline-focus-600', 'dark:outline-focus-500'),
			'focus-hue',
		],
	},
	/**
	 * The inset ring of a box whose control has keyboard focus. The control
	 * removes its own outline, and the box draws the ring around the control and
	 * its neighbors. A control that sits deeper, such as an action in an affix
	 * slot or a header in a nested panel, keeps its own ring. Each entry carries
	 * the forced-colors outline of `forced.ring.inset`.
	 */
	within: {
		/** A row whose child control has the focus: the affixed row of Nav, Sidebar, and ChatList, and the row of JsonTree. */
		row: [
			'ring-inset has-[>:focus-visible]:ring-2',
			...mode('has-[>:focus-visible]:ring-focus-600', 'dark:has-[>:focus-visible]:ring-focus-500'),
			'forced-colors:has-[>:focus-visible]:outline-solid forced-colors:has-[>:focus-visible]:outline-2',
			'forced-colors:has-[>:focus-visible]:-outline-offset-2 forced-colors:has-[>:focus-visible]:outline-[Highlight]',
			'has-[>:focus-visible]:[--focus-offset:-2px] has-[>:focus-visible]:data-focus-arriving:ring-transparent',
			'has-[>:focus-visible]:focus-hue',
		],
		/**
		 * The same ring on a surface inside the `group` row, such as the active
		 * indicator. The row paints its ring beneath a positioned descendant, so
		 * the opaque surface draws the ring again.
		 */
		indicator: [
			'ring-inset group-has-[>:focus-visible]:ring-2',
			...mode(
				'group-has-[>:focus-visible]:ring-focus-600',
				'dark:group-has-[>:focus-visible]:ring-focus-500',
			),
			'forced-colors:group-has-[>:focus-visible]:outline-solid forced-colors:group-has-[>:focus-visible]:outline-2',
			'forced-colors:group-has-[>:focus-visible]:-outline-offset-2 forced-colors:group-has-[>:focus-visible]:outline-[Highlight]',
			// The row paints the ring that travels, so the surface clears its ring with the ring of the row.
			'group-has-[>:focus-visible]:group-data-focus-arriving:ring-transparent',
			'group-has-[>:focus-visible]:focus-hue',
		],
		/** A section whose heading holds the control that has the focus: the item of Accordion. */
		heading: [
			'ring-inset has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:ring-2',
			...mode(
				'has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:ring-focus-600',
				'dark:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:ring-focus-500',
			),
			'forced-colors:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:outline-solid forced-colors:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:outline-2',
			'forced-colors:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:-outline-offset-2 forced-colors:has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:outline-[Highlight]',
			'has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:[--focus-offset:-2px]',
			'has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:data-focus-arriving:ring-transparent',
			'has-[>:is(h1,h2,h3,h4,h5,h6)>:focus-visible]:focus-hue',
		],
	},
	/**
	 * The ring that travels from the ring of the element that had the keyboard
	 * focus to the ring of the element that has it, for a key that roves the
	 * focus in one widget. It is a box of its own, so
	 * its stroke is a border of the width and the color of each ring here. It
	 * shows only while it travels, and forced colors stop the travel, so it
	 * needs no fallback.
	 */
	travel: [
		'box-border border-2 border-solid',
		...mode('border-focus-600', 'dark:border-focus-500'),
		'focus-hue',
	],
	lifted: {
		/**
		 * The raise itself, for whichever box is picked up. The `!` beats the inline
		 * `z-index` that Motion's `Reorder.Item` writes on a row of a List.
		 */
		raise: ['z-10!', 'shadow-md', ...liftMark],
		/**
		 * The forced-colors mark of a lift alone, for a lifted box that keeps a raise
		 * of its own, such as the card of a Dashboard tile.
		 */
		mark: liftMark,
		/**
		 * Violet accent for a lifted host whose indicator is an inset ring. When the
		 * raised box holds the focus itself, its focus fallback (`forced.ring.inset`)
		 * is behind the `focus-visible` gate, so it overrides the mark. Thus the
		 * accent also gives that fallback the width and the offset of the mark.
		 */
		ring: [
			'focus-visible:ring-violet-600',
			// The focus ring that travels does not travel to a violet ring.
			'focus-visible:[--focus-offset:initial]',
			'forced-colors:focus-visible:outline-4 forced-colors:focus-visible:-outline-offset-4',
		],
		/** Violet accent for a lifted host whose indicator is an outset outline. */
		outline: ['focus-visible:outline-violet-600', 'focus-visible:[--focus-offset:initial]'],
	},
} as const
