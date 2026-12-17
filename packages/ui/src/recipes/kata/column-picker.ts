/**
 * Column picker kata: object-literal surface for `<ColumnPicker>` (cascading
 * Miller columns of checkable rows) and `<ColumnPickerLayout>`, the grid that
 * sets the picker beside a summary panel. It has no variant axis. `column` nests the
 * per-column slots (header, title row, toolbar, list, empty state, skeleton
 * row) and `row` nests the checkable row's parts. The viewed row holds a `Mark` and is marked with
 * `data-current`, a row whose checkbox is unavailable with `data-disabled`.
 */
import { mode } from '../../core/recipe'
import { hannou, iro, ji, kasane, narabi, omote, sen } from '../kiso'

const { cursor, fg } = hannou
const { text } = iro
const { size } = ji
const { rounded, travel } = kasane
const { flex, touch } = narabi
const { bg } = omote
const { border, focus } = sen

/** Hairline under a header or between rows. */
const rule = ['border-b', ...border.color.subtle]

/** Washed header strip, shared with the summary panel's look by value, not import. */
const headerWash = mode('bg-zinc-50', 'dark:bg-zinc-900/50')

export const k = {
	/**
	 * The picker is the container of its columns (`ColumnPickerNarrowStyle`), so
	 * its content does not size it. A picker that sizes to its content takes the
	 * width of the wide layout: one column per level, each at its smallest width.
	 * The variables come from the props: `--column-picker-levels`,
	 * `--column-picker-column` (the smallest width of a column), and
	 * `--column-picker-row` (the height of a row). On a coarse pointer, the
	 * pitch of the rows is at least the coarse floor, as `touch.pitchRow` gives
	 * each row.
	 */
	base: [
		flex.col,
		'h-128 min-h-0 overflow-hidden',
		'@container/column-picker [contain-intrinsic-inline-size:calc(var(--column-picker-levels)*var(--column-picker-column))]',
		'[--column-picker-pitch:var(--column-picker-row)] pointer-coarse:[--column-picker-pitch:max(var(--column-picker-row),2.75rem)]',
		rounded.lg,
		border.default,
		bg.surface,
	],
	/** The columns track: one grid column per level. A narrow picker takes one track. */
	columns: [
		'grid flex-1 min-h-0',
		'grid-cols-[repeat(var(--column-picker-levels),minmax(var(--column-picker-column),1fr))]',
	],
	column: {
		/**
		 * A rule separates a column from the column before it. The first column
		 * has none, also while the columns after it hide.
		 */
		base: [
			flex.col,
			'min-h-0 min-w-0 not-first:border-s',
			mode('border-zinc-950/10', 'dark:border-white/10'),
		],
		/**
		 * On a coarse pointer, the gap is wider, so the search field and the
		 * actions under it are not in reach of one finger.
		 */
		header: [flex.col, 'gap-2 pointer-coarse:gap-3 p-2.5', ...rule, headerWash],
		/** The heading and the count. In the narrow layout, it is the `<nav>` of the trail. */
		titleRow: ['flex items-baseline justify-between gap-2'],
		/** The trail of the narrow layout: the crumbs take the size of the heading. */
		trail: ['min-w-0', size.sm],
		/** A crumb of a column before the one on screen. A press shows that column again. */
		crumb: ['relative', rounded.sm, text.muted, fg.hover, focus.ring, ...cursor],
		/** The item of the heading. It can be narrower than its text, so a long heading truncates. */
		current: 'min-w-0',
		title: ['min-w-0 truncate', size.sm, 'font-semibold', text.default],
		count: ['shrink-0', size.xs, text.muted],
		actions: [flex.row, 'flex-wrap gap-0.5 *:whitespace-nowrap'],
		/** The consumer's per-level slot, between the toolbar and the list. */
		slot: ['px-2.5 py-2'],
		/**
		 * The scroller of a column. It keeps the default `overscroll-behavior`, so
		 * a wheel that the column cannot use, such as at its end or when it has no
		 * overflow, scrolls the page. The list is a stacking context, so a row can
		 * go under the other rows while its mark travels.
		 */
		list: [travel.group, 'relative flex-1 min-h-0 overflow-x-hidden overflow-y-auto'],
		empty: [flex.col, 'items-center justify-center gap-1 p-6 text-center', size.sm, text.muted],
		skeleton: [flex.row, 'h-(--column-picker-row) gap-2 ps-2.5 pe-2', touch.pitchRow, ...rule],
		skeletonText: 'w-2/3',
	},
	row: {
		/** On a coarse pointer, a row takes the coarse floor (`touch.pitchRow`). */
		base: [
			'group/row relative',
			flex.row,
			'h-(--column-picker-row) gap-2 pe-2',
			touch.pitchRow,
			...rule,
			size.sm,
			text.default,
			...mode(
				'hover:bg-zinc-950/2.5 has-focus-visible:bg-zinc-950/5',
				'dark:hover:bg-white/2.5 dark:has-focus-visible:bg-white/5',
			),
			// The row is a stacking context, so its `Mark` paints over the hover wash
			// of the row and under the content of the row. While the mark travels, the
			// row goes under the other rows, so their content paints over the mark.
			travel.under,
		],
		/**
		 * The `Mark` of the viewed row: a wash with a rail of 3 px at the start
		 * edge. It travels to the next viewed row of its column, and the rail
		 * stretches with it.
		 */
		mark: [
			'-z-1 rounded-none',
			// The narrow style hides the mark before the picker measures (`ColumnPickerNarrowStyle`).
			'[display:var(--column-picker-open-mark,block)]',
			...mode(
				'bg-blue-50 shadow-[inset_--spacing(0.75)_0_0_var(--color-blue-600)] rtl:shadow-[inset_--spacing(-0.75)_0_0_var(--color-blue-600)]',
				'dark:bg-blue-500/10 dark:shadow-[inset_--spacing(0.75)_0_0_var(--color-blue-500)] dark:rtl:shadow-[inset_--spacing(-0.75)_0_0_var(--color-blue-500)]',
			),
		],
		/**
		 * The cell of the checkbox, at the start of the row. On a coarse pointer,
		 * it is as wide as the coarse floor, so the hit area of the checkbox fills
		 * it and does not reach the label.
		 */
		check: [
			'flex shrink-0 self-stretch items-center ps-2.5',
			'pointer-coarse:w-11 pointer-coarse:justify-center pointer-coarse:ps-0',
		],
		/**
		 * Unavailable checkbox: dimmed, but still focusable so the row can be opened.
		 * It sits above the stretched label, so it stays its own target.
		 */
		checkbox: [
			'relative z-10',
			'group-data-disabled/row:opacity-50 group-data-disabled/row:*:cursor-not-allowed',
		],
		/** The label's `::after` stretches over the row, so the whole row is its target. */
		label: [
			'min-w-0 flex-auto truncate text-start outline-none',
			"after:absolute after:inset-0 after:content-['']",
			// The narrow style keeps the open label at the weight of the row before the picker measures.
			'group-data-current/row:[font-weight:var(--column-picker-open-weight,600)]',
			...cursor,
		],
		/** A leaf row only checks its checkbox, so an unavailable one refuses the pointer. */
		leaf: 'group-data-disabled/row:cursor-not-allowed',
		meta: ['min-w-0 max-w-1/2 shrink-[4] truncate', size.xs, text.muted, iro.on.glass],
		chevron: ['shrink-0', text.muted],
	},
	/** Picker beside a summary panel; stacks below `lg`. */
	layout: [
		'grid min-h-0 gap-4',
		'lg:h-150 lg:grid-cols-[minmax(0,1fr)_--spacing(72)] lg:*:h-full',
		'*:max-h-128 lg:*:max-h-none',
	],
} as const
