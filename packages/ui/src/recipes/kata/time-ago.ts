/**
 * TimeAgo kata: the unit of the `<time>` that holds the relative text. The
 * `skeleton` line stands in for the text until the mount. A text of the server
 * shows from the first paint, over a `sizer` that holds its width. The digits
 * are tabular, so two counts with the same number of digits have one width.
 * Thus the sizer holds one text for each width class (`formatTimeAgoText`).
 */
import { defineKata } from '../../core/recipe'
import { kokkaku } from '../kiso'

export const k = defineKata(
	{
		base: 'inline-flex w-fit shrink-0 tabular-nums',
		/**
		 * The `<time>` while it holds the skeleton line. The line is an empty box,
		 * so it has no baseline. Its bottom edge then sits on the baseline of the
		 * text, and the line box grows by the descent of the text. Thus the
		 * `<time>` aligns to the top of the line, and the line keeps the height of
		 * the text.
		 */
		pending: { true: 'align-top', false: '' },
		/**
		 * The `<time>` while it stacks the texts of the sizer under its text, in
		 * one grid cell. The cell takes the width of the widest text.
		 */
		sized: { true: 'inline-grid', false: '' },
		defaults: { pending: false, sized: false },
	},
	{
		skeleton: kokkaku.timeAgo,
		/** The text, and each text of the sizer, in the one cell of the grid. */
		cell: 'col-start-1 row-start-1',
		/** A text of the sizer: it holds the width and shows nothing. */
		sizer: 'invisible',
	},
)
