/**
 * ChatActivity kata: the log of what an agent did. The root holds the
 * `header` and the groups of rows. A row is a grid of three columns: the
 * `marker` with its rail and its `node`, the `body` with the line and the
 * quote, and the `timestamp`. A `phase` row names a group, and keeps the rail
 * in its first column.
 */
import { defineKata, mode } from '../../core/recipe'
import { iro, ji, narabi, sen } from '../kiso'

const { palette, text } = iro
const { size } = ji
const { flex } = narabi
const { border, forced } = sen

/**
 * The columns of each row. Each row sets the same columns, so the rail, the
 * text, and the times line up from row to row with no shared grid.
 */
const columns = 'grid grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-3'

export const k = defineKata({
	base: [flex.col, size.sm, ...text.default],
	slots: {
		header: [flex.row, 'items-baseline gap-2 border-b pb-3 mb-1', ...border.color.subtle],
		label: 'font-medium',
		title: ['min-w-0 truncate', ...text.muted],
		count: ['ms-auto shrink-0 tabular-nums', size.xs, ...text.muted],
		list: 'list-none p-0 m-0',
		/**
		 * The name of a group sits on the text column, with the rail beside it.
		 * The room above it parts the group from the rows before it. The room is
		 * in the name and not in the row, so the rail runs through it.
		 */
		phase: [columns, ...text.muted],
		phaseName: ['pt-5 pb-1 font-medium uppercase tracking-wide', size['2xs']],
		/** The text and the time share the baseline of the first line. */
		item: [columns, 'items-baseline leading-6'],
		/**
		 * The rail runs through the row, and the node sits on the middle of the
		 * first line of the text. The segment above the node is as tall as the
		 * room above the text and half of the rest of the line (`1lh`). The
		 * segment below the node fills the rest of the row, so the segments of
		 * two rows meet.
		 */
		marker: [flex.col, 'items-center self-stretch'],
		segment: {
			base: 'w-px',
			edge: {
				above: 'h-[calc(0.5rem+(1lh-1.25rem)/2)] shrink-0',
				below: 'flex-1',
				through: 'flex-1',
			},
			// A segment past the first or the last event keeps its room, so the node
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
		/**
		 * The node on the rail. An event with a status shows its icon on the soft
		 * fill of its hue. Forced colors remove the fill, so the node of a status
		 * keeps a ring, and a plain dot stays apart from a dot that runs. A plain
		 * event shows a small dot.
		 */
		node: {
			base: [flex.row, 'size-5 shrink-0 items-center justify-center rounded-full'],
			tone: {
				plain: '',
				done: [palette.soft.green, forced.outline],
				failed: [palette.soft.red, forced.outline],
				running: [palette.soft.blue, forced.outline],
			},
		},
		point: ['size-1.5 rounded-full', ...mode('bg-zinc-400', 'dark:bg-zinc-500'), forced.shape],
		/** The dot of a step that runs. The dot takes its hue from its status. */
		pulse: 'size-1.5',
		body: 'py-2',
		/**
		 * The prose of a line is muted, and the actor and the things that the
		 * work touched carry the ink. A reader thus finds them first.
		 */
		line: [...text.muted],
		actor: ['font-medium', ...text.default],
		/** A thing that the work touched: a name in the ink of the text, after a muted icon. */
		ref: {
			base: ['font-medium', ...text.default],
			code: {
				// A branch, a commit, or a file is a name from code.
				true: 'font-mono font-normal',
				false: '',
			},
		},
		refIcon: ['me-1 inline-block align-[-0.125em]', ...text.muted],
		diff: ['font-mono tabular-nums whitespace-nowrap', size.xs],
		added: text.success,
		removed: text.error,
		/** How a step ended, in the hue of its status. */
		result: {
			base: 'font-medium',
			status: {
				done: text.success,
				failed: text.error,
				running: text.primary,
			},
		},
		quote: ['mt-1.5 border-s-2 ps-3', ...border.color.subtle],
		decision: [flex.row, 'mt-1.5 items-center gap-1', size.xs, ...text.muted],
		timestamp: ['tabular-nums whitespace-nowrap', size.xs, ...text.muted],
	},
	defaults: { edge: 'below', shown: true, tone: 'plain', code: false, status: 'done' },
})
