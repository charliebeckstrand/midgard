/**
 * Column picker kata: object-literal surface for `<ColumnPicker>` (cascading
 * Miller columns of checkable rows) and `<ColumnPickerLayout>`, the grid that
 * sets the picker beside a summary panel. It has no variant axis. `column` nests the
 * per-column slots (header, title row, toolbar, list, empty state, skeleton
 * row) and `row` nests the checkable row's parts. The viewed row is marked with
 * `data-current`, a row whose checkbox is unavailable with `data-disabled`.
 */
import { mode } from '../../core/recipe'
import { hannou, iro, ji, kasane, narabi, omote, sen } from '../kiso'

const { cursor } = hannou
const { text } = iro
const { size } = ji
const { rounded } = kasane
const { flex } = narabi
const { bg } = omote
const { border } = sen

/** Hairline under a header or between rows. */
const rule = ['border-b', ...border.color.subtle]

/** Washed header strip, shared with the summary panel's look by value, not import. */
const headerWash = mode('bg-zinc-50', 'dark:bg-zinc-900/50')

export const k = {
	base: [flex.col, 'h-128 min-h-0 overflow-hidden', rounded.lg, border.default, bg.surface],
	/** The columns track. Wide: one grid column per level, separated by rules. */
	columns: [
		'grid flex-1 min-h-0 grid-cols-1',
		mode('divide-x divide-zinc-950/10', 'dark:divide-white/10'),
	],
	column: {
		base: [flex.col, 'min-h-0 min-w-0'],
		header: [flex.col, 'gap-2 p-2.5', ...rule, headerWash],
		back: '-ms-1 self-start',
		titleRow: ['flex items-baseline justify-between gap-2'],
		title: ['min-w-0 truncate', size.sm, 'font-semibold', text.default],
		count: ['shrink-0', size.xs, text.muted],
		actions: [flex.row, 'flex-wrap gap-0.5 *:whitespace-nowrap'],
		/** The consumer's per-level slot, between the toolbar and the list. */
		slot: ['px-2.5 py-2'],
		list: ['relative flex-1 min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain'],
		empty: [flex.col, 'items-center justify-center gap-1 p-6 text-center', size.sm, text.muted],
		skeleton: [flex.row, 'gap-2 ps-2.5 pe-2', ...rule],
		skeletonText: 'w-2/3',
	},
	row: {
		base: [
			'group/row relative',
			flex.row,
			'gap-2 ps-2.5 pe-2',
			...rule,
			size.sm,
			text.default,
			...mode(
				'hover:bg-zinc-950/2.5 has-focus-visible:bg-zinc-950/5',
				'dark:hover:bg-white/2.5 dark:has-focus-visible:bg-white/5',
			),
			...mode(
				'data-current:bg-blue-50 data-current:shadow-[inset_--spacing(0.75)_0_0_var(--color-blue-600)] rtl:data-current:shadow-[inset_--spacing(-0.75)_0_0_var(--color-blue-600)]',
				'dark:data-current:bg-blue-500/10 dark:data-current:shadow-[inset_--spacing(0.75)_0_0_var(--color-blue-500)] dark:rtl:data-current:shadow-[inset_--spacing(-0.75)_0_0_var(--color-blue-500)]',
			),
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
			'group-data-current/row:font-semibold',
			...cursor,
		],
		/** A leaf row only checks its checkbox, so an unavailable one refuses the pointer. */
		leaf: 'group-data-disabled/row:cursor-not-allowed',
		meta: ['min-w-0 max-w-1/2 shrink-[4] truncate', size.xs, text.muted],
		chevron: ['shrink-0', text.muted],
	},
	/** Picker beside a summary panel; stacks below `lg`. */
	layout: [
		'grid min-h-0 gap-4',
		'lg:h-150 lg:grid-cols-[minmax(0,1fr)_--spacing(72)] lg:*:h-full',
		'*:max-h-128 lg:*:max-h-none',
	],
} as const
