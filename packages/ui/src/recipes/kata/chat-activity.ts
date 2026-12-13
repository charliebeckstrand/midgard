/**
 * ChatActivity kata: the log of what an agent did. The root holds the
 * `header` and the groups of rows. A row is a grid of three columns: the
 * `marker` with its rail, the `body` with the line and the quote, and the
 * `timestamp`. A `phase` row names a group, and keeps the rail in its first
 * column.
 */
import { defineKata, mode } from '../../core/recipe'
import { iro, ji, narabi, omote, sen } from '../kiso'

const { text } = iro
const { size } = ji
const { flex } = narabi
const { bg } = omote
const { forced } = sen

/**
 * The columns of each row. Each row sets the same columns, so the rail, the
 * text, and the times line up from row to row with no shared grid.
 */
const columns = 'grid grid-cols-[0.5rem_minmax(0,1fr)_auto] gap-x-3'

export const k = defineKata({
	base: [flex.col, size.sm, ...text.default],
	slots: {
		header: [flex.row, 'items-baseline gap-2 pb-3'],
		label: 'font-medium',
		title: ['min-w-0 truncate', ...text.muted],
		count: ['ms-auto shrink-0 tabular-nums', ...text.muted],
		list: 'list-none p-0 m-0',
		/**
		 * The name of a group sits on the text column, with the rail beside it.
		 * The room above it parts the group from the rows before it. The room is
		 * in the name and not in the row, so the rail runs through it.
		 */
		phase: [columns, ...text.muted],
		phaseName: ['pt-4 pb-1 font-medium', size.xs],
		/**
		 * The text and the time share the baseline of the first line. A line is
		 * as tall as a chip of the `sm` step, so a chip does not move the line
		 * or the dot beside it.
		 */
		item: [columns, 'items-baseline leading-7'],
		/**
		 * The rail runs through the row, and the dot sits on the middle of the
		 * first line of the text. The segment above the dot is as tall as the
		 * room above the text and half of the rest of the line (`1lh`). The
		 * segment below the dot fills the rest of the row, so the segments of
		 * two rows meet.
		 */
		marker: [flex.col, 'items-center self-stretch'],
		segment: {
			base: 'w-0.5',
			edge: {
				above: 'h-[calc(0.375rem+(1lh-0.5rem)/2)] shrink-0',
				below: 'flex-1',
				through: 'flex-1',
			},
			// A segment past the first or the last event keeps its room, so the dot
			// stays in place, and paints nothing.
			shown: {
				true: [
					...mode('bg-zinc-200', 'dark:bg-zinc-700'),
					// The rail is only a background, which forced colors remove.
					forced.shape,
				],
				false: '',
			},
		},
		dot: 'size-2 shrink-0',
		body: 'py-1.5',
		/**
		 * The prose of a line is muted, and the actor and the chips carry the
		 * ink. A reader thus finds who acted and what they touched first.
		 */
		line: [...text.muted],
		actor: ['font-medium', ...text.default],
		// A chip fills the line of prose from its top, so it does not make the line taller.
		chip: 'align-top',
		diff: 'tabular-nums whitespace-nowrap',
		added: text.success,
		removed: text.error,
		// Forced colors replace the fill, so the quote keeps its edge as an outline.
		quote: ['mt-2 rounded-xl px-3 py-2', bg.tint, forced.outline],
		decision: ['mt-1', size.xs, ...text.muted],
		timestamp: ['tabular-nums whitespace-nowrap', size.xs, ...text.muted],
	},
	defaults: { edge: 'below', shown: true },
})
