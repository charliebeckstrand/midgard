/**
 * ChatActivity kata: the log of what an agent did. The root holds the
 * `header` and the groups of rows. A row is a grid of three columns. The
 * `marker` holds a `lane` for each lane of the log. The `body` holds the line,
 * the detail, and the quote. The `timestamp` holds the time and the duration.
 * The lane of the event holds its `node`. A `phase` row names a group, and
 * keeps the rails in its first column.
 */
import { defineKata, mode } from '../../core/recipe'
import { hannou, iro, ji, narabi, sen, ugoki } from '../kiso'

const { palette, text } = iro
const { size } = ji
const { flex } = narabi
const { border, focus, forced } = sen
const { cursor, fg } = hannou
const { css } = ugoki

/**
 * The columns of each row. Each row sets the same columns, and has a lane for
 * each lane of the log, so the rails, the text, and the times line up from
 * row to row with no shared grid.
 */
const columns = 'grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3'

export const k = defineKata({
	base: [flex.col, size.sm, ...text.default],
	slots: {
		header: [flex.row, 'items-baseline gap-2 border-b pb-3 mb-1', ...border.color.subtle],
		label: 'font-medium',
		title: ['min-w-0 truncate', ...text.muted],
		count: ['ms-auto shrink-0 tabular-nums', size.xs, ...text.muted],
		/**
		 * The items of the log. In a scroll region, an item above the view can
		 * change height. The window of the log then corrects the scroll offset.
		 * It must be the only correction, so the native scroll anchor of the
		 * browser skips the items, as for a windowed grid body.
		 */
		log: {
			base: '',
			region: {
				true: '[overflow-anchor:none]',
				false: '',
			},
		},
		list: 'list-none p-0 m-0',
		/**
		 * The name of a group sits on the text column, with the rail beside it.
		 * The room above it parts the group from the rows before it. The room is
		 * in the name and not in the row, so the rail runs through it. The lanes
		 * take the size of the name, so `1lh` beside it is the line of the name.
		 */
		phase: [columns, ...text.muted, size['2xs']],
		phaseName: 'pt-5 pb-1 font-medium uppercase tracking-wide',
		/**
		 * The name of a finished phase is a disclosure: the name, the count of
		 * its rows, and a chevron that points down while the rows show. It stays
		 * muted as the other names, and takes the ink on hover.
		 */
		phaseToggle: [
			'inline-flex items-center gap-0.5 rounded-sm uppercase',
			fg.hover,
			focus.ring,
			...cursor,
		],
		/** The text and the time share the baseline of the first line. */
		item: [columns, 'items-baseline leading-6'],
		/** The lanes of a row, side by side. */
		marker: 'flex self-stretch',
		/**
		 * A rail runs through the lane, and the node sits on the middle of the
		 * first line of the text. The segment above the node is as tall as the
		 * room above the text and half of the rest of the line (`1lh`). A lane
		 * with no node keeps its room with a segment `past` it. The segment below
		 * the node fills the rest of the row, so the segments of two rows meet.
		 */
		lane: [flex.col, 'relative w-5 items-center'],
		segment: {
			base: 'w-px',
			edge: {
				above: 'h-[calc(0.5rem+(1lh-1.25rem)/2)] shrink-0',
				past: 'h-5 shrink-0',
				below: 'flex-1',
				through: 'flex-1',
				// The rail above the middle of the line of a name, under its room
				// (`pt-5` of the name).
				name: 'h-[calc(1.25rem+0.5lh)] shrink-0',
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
		 * A turn between the main rail and a branch, drawn by the lane of the
		 * branch. It goes from the top of the row to the middle of the node, and
		 * its style sets `--lane`, the column of the branch. A `fork`
		 * goes down the main rail and turns to the side of the node on the
		 * branch. A `merge` goes down the branch and turns to the side of the
		 * node on the main rail. The half pixels put each line on the middle of
		 * the rails. Forced colors keep a border, so the turn needs no fallback.
		 */
		turn: {
			base: [
				'absolute top-0 h-[calc(0.5rem+0.5lh+0.5px)] border-b',
				...mode('border-zinc-200', 'dark:border-zinc-700'),
			],
			above: {
				fork: 'end-full w-[calc(var(--lane)*1.25rem-0.625rem+0.5px)] rounded-es-[0.625rem] border-s',
				merge:
					'end-[calc(50%-0.5px)] w-[calc((var(--lane)-1)*1.25rem+0.625rem+0.5px)] rounded-ee-[0.625rem] border-e',
			},
		},
		/**
		 * A turn between the main rail and a branch beside the name of a
		 * collapsed phase, drawn by the lane of the branch. It goes from the top
		 * of the name to the middle of its line, from the middle of the main
		 * rail to the middle of the branch. A `fork` turns down into the branch,
		 * and a `merge` turns down into the main rail.
		 */
		nameTurn: {
			base: [
				'absolute top-0 end-[calc(50%-0.5px)] h-[calc(1.25rem+0.5lh+0.5px)] w-[calc(var(--lane)*1.25rem+1px)] border-b',
				...mode('border-zinc-200', 'dark:border-zinc-700'),
			],
			above: {
				fork: 'rounded-es-[0.625rem] border-s',
				merge: 'rounded-ee-[0.625rem] border-e',
			},
		},
		/**
		 * The node on the rail. An event with a status shows its mark on the soft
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
		/**
		 * A thing that the work touched: an icon and a name, both in the ink of
		 * the text, so they read as one thing apart from the muted prose. The name
		 * can wrap.
		 */
		ref: {
			base: ['font-medium', ...text.default],
			code: {
				// A branch, a commit, or a file is a name from code.
				true: 'font-mono font-normal',
				false: '',
			},
		},
		/**
		 * The icon of a ref and a word joiner after it, as one piece that does
		 * not wrap. Unicode forbids a break after the joiner, so no line ends
		 * between the icon and the name. A copy of the line leaves the joiner out.
		 */
		refLead: 'whitespace-nowrap select-none',
		refIcon: 'me-1 inline-block align-[-0.125em]',
		diff: ['font-mono tabular-nums whitespace-nowrap', size.xs],
		added: text.success,
		removed: text.error,
		/**
		 * How a step ended, in the hue of its status. It does not wrap, so it
		 * goes to the next line as one piece, as a diff does.
		 */
		result: {
			base: 'font-medium whitespace-nowrap',
			status: {
				done: text.success,
				failed: text.error,
				running: text.primary,
			},
		},
		/**
		 * The button that opens the detail of a row, at the end of its line: a
		 * small muted word and a chevron that turns while the detail is open. It
		 * does not wrap, so it goes to the next line as one piece.
		 */
		detailTrigger: [
			'group/detail inline-flex items-center gap-0.5 whitespace-nowrap rounded-sm align-baseline',
			size.xs,
			...text.muted,
			fg.hover,
			...fg.expanded,
			focus.ring,
			...cursor,
		],
		detailChevron: [css.transform, css.collapse, 'group-aria-expanded/detail:rotate-180'],
		detail: ['mt-1.5', size.sm],
		quote: ['mt-1.5 border-s-2 ps-3', ...border.color.subtle],
		/** The buttons that answer a quote while the agent waits. */
		ask: [flex.row, 'mt-2 flex-wrap gap-2'],
		/**
		 * The record of the answer. It takes the focus from the button that
		 * answered, so it shows the ring of the package while it holds it.
		 */
		decision: [
			flex.row,
			'mt-1.5 w-fit items-center gap-1 rounded-sm',
			size.xs,
			...text.muted,
			focus.ring,
		],
		/**
		 * The time of the event, and under it the time that its step took. The
		 * column stays as wide as a time, so a duration does not take room from
		 * the line on a phone.
		 */
		timestamp: [flex.col, 'items-end tabular-nums whitespace-nowrap', size.xs, ...text.muted],
		duration: '',
	},
	defaults: {
		edge: 'below',
		shown: true,
		above: 'fork',
		tone: 'plain',
		code: false,
		status: 'done',
		region: false,
	},
})
