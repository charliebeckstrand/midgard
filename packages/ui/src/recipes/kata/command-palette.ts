/**
 * Command-palette kata: the unit of the grouped result listbox of
 * `<CommandPalette>`, with no axes. The root slot `base` is the scroll body
 * that holds the listbox, which hides while the listbox holds no result.
 * `search` is the row of the search field and the X close, `field` is the cell
 * of the search field in that row, and `actions` is the cell of the controls
 * between the two. `group` holds the rows of a group, `title` is the
 * heading of a group, and `empty` is the no-results status. `item` is the unit
 * of a result row, which extends the item group. `note` is a row that is no
 * command: it has the box and the text of a result row, and no hover, roved, or
 * disabled look.
 */
import { defineKata, mode } from '../../core/recipe'
import { dan, iro, ji, narabi, sen, shaku } from '../kiso'
import { item } from '../kumi/item'

const { text } = iro
const { size } = ji
const { flex } = narabi
const { forced } = sen

/** The box of a row: its line, its padding, and the size of its icon and its swatch. */
const box = [
	flex.row,
	'w-full',
	'px-2',
	'py-2.5 sm:py-1.5',
	...narabi.item,
	// The chrome of a row is fixed, so its icon, its swatch, and its gap are
	// fixed at `md` too.
	shaku.icon.slot.md,
	shaku.swatch.slot.md,
	'gap-2',
]

/** The result row: an icon, a label, and a shortcut on one line. */
const row = defineKata({
	extends: item,
	base: [
		...box,
		// Deepen the wash when the active row is also hovered, so the
		// keyboard-roved item stays distinguishable under the pointer. The
		// `not-disabled:not-data-disabled` guards mirror `hannou.tint` to
		// out-specify its hover rule (otherwise the shared /5 wash wins). Inside a
		// glass parent, the hover wash and the active wash are both 10%. The step
		// there doubles to 20%, and the glass group out-specifies `tint.glass.base`.
		...mode(
			'not-disabled:not-data-disabled:data-active:hover:bg-zinc-950/10 group-data-glass/glass:not-disabled:not-data-disabled:data-active:hover:bg-zinc-950/20',
			'dark:not-disabled:not-data-disabled:data-active:hover:bg-white/10 dark:group-data-glass/glass:not-disabled:not-data-disabled:data-active:hover:bg-white/20',
		),
	],
	// The text of a row is fixed at `md`, so the description is fixed one step
	// below it.
	slots: { description: size.sm },
})

export const k = defineKata(
	{
		// The body of the listbox: collapses while it holds no result, so that it
		// adds no gap of the panel under the search input. A result is an option,
		// or a `VirtualOptions` wrapper with items, as the palette counts it. The
		// rule reads the presence of a result and not `:empty` on the listbox:
		// WebKit does not match `:has()` again when a `:empty` inside it changes,
		// so the body stayed hidden after the first rows came.
		base: 'not-has-[[role=option],[data-slot=virtual-options]:not([data-empty])]:hidden',
		slots: {
			// The search field takes the free width, and the X close stays at the end.
			search: [flex.row, dan.gap.scale.sm, dan.gap.touch.search],
			field: ['min-w-0', 'flex-1'],
			// The gap also caps the hit areas of the controls (`TouchTarget`), so they
			// do not overlap. The search row caps that of the X close in the same way.
			actions: [flex.row, 'shrink-0', dan.gap.scale.sm, dan.gap.touch.x.sm],
			// The gap between two groups is the gap between two rows. A heading thus has
			// the same space above its text as below it: its padding, the gap, and the
			// padding of a row.
			group: [
				'group/palette-group',
				flex.col,
				'gap-0.5',
				'not-first:mt-0.5',
				dan.space.panel.level,
			],
			// The first heading follows the slot gap of the panel and no row, so its
			// top padding is the rest of that same space.
			title: [
				'p-2',
				'group-first/palette-group:pt-1 sm:group-first/palette-group:pt-0',
				size.xs,
				text.muted,
				'font-medium',
			],
			// The reader cannot pick the note, so it has the cursor of a disabled row.
			// It does not dim, because its text is there to read.
			note: [...box, text.default, size.md, forced.text, 'cursor-not-allowed'],
			// The no-results status after the body: a persistent `<output>`
			// (role=status). It never hides, because a live region speaks only while it
			// is in the accessibility tree. The palette writes its text on zero results.
			// While it holds no text, it is out of the flow, so it adds no gap of the
			// panel.
			empty: ['block', 'empty:sr-only', 'not-empty:p-2', size.sm, text.muted],
		},
	},
	{
		item: row,
	},
)
