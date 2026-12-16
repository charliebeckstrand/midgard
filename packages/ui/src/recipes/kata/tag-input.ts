import { defineKata } from '../../core/recipe'
import { dan, narabi, omote, sen } from '../kiso'

const { flex } = narabi
const { focus } = sen

/**
 * The chip below `xs`. Under an `xs` or an `sm` host, the inner slot of the
 * row is below `xs`. There the core sets `--ui-below-xs` to `1` (`BELOW_XS` in
 * `core/density/utilities.ts`), and each value below takes effect. Each value
 * is `0` while the row is at a step.
 *
 * The chips take the `xs` step and 4px less height: 24px. So an `sm` field
 * keeps 4px around a chip, and an `xs` field 1px. The text keeps the `xs` size.
 */
const belowXs = {
	chip: [
		// The label takes a line 2px shorter: 18px for the 12px text of `xs`.
		'*:not-data-slot:leading-[calc(1lh-var(--spacing)*0.5*var(--ui-below-xs))]',
		// The remove button takes only the room of its glyph: its margin cancels
		// the block padding of a bare icon button at `xs` (`dan.size.button.bare`).
		// Its hit area stays (`TouchTarget`).
		'*:data-[slot=icon-button]:my-[calc(var(--spacing)*-0.75*var(--ui-below-xs))]',
		// The remove buttons of two rows are then 4px nearer, so their hit areas
		// meet 4px sooner. The touch gap of the row is in `--tags-gap-y`.
		'[--touch-target-gap-y:calc(var(--tags-gap-y)-var(--spacing)*var(--ui-below-xs))]',
	],
	/** The strut of the add button takes the same 4px less than a chip at `xs`. */
	strut: 'my-[calc(var(--spacing)*-0.5*var(--ui-below-xs))]',
}

export const k = defineKata({
	slots: {
		// A tag's bordered, inline box can't carry an outset stroke; focus reads
		// through an inset ring (see `sen.focus` shapes). The leading pad of the
		// removable chip is `removable` of the Badge kata. The chip takes the step
		// of the inner slot of the row, two steps below the host Input.
		badge: [focus.inset, ...belowXs.chip],
		// The row of tags is an inner slot (`data-density="inner"`), two steps
		// below the host Input, so a chip leaves room in a frame of the height of
		// the Input. The row adds no block padding, and the field keeps the height
		// of an Input.
		//
		// The row caps the hit areas of the remove buttons (`TouchTarget`) at the
		// space between them. When the row wraps, the buttons of two rows are the
		// `xs` gap of the row and the `py-ring-1` pad of two chips apart, and 4px
		// nearer below `xs` (`belowXs`). Along the
		// row, a one-letter tag still puts the gap, the leading pad, and the inner
		// gap of its chip between two buttons.
		//
		// By default the row stays on one line and scrolls on the inline axis
		// (`omote.rail`). A chip does not shrink with the other chips. A tag wider
		// than the row truncates to the row (`BadgeRemovable`).
		// With `wrap`, the row wraps.
		tags: {
			base: [dan.gap.touch.tags.x, dan.gap.touch.tags.y],
			wrap: { true: '', false: [...omote.rail, '*:shrink-0'] },
		},
		/**
		 * The box of the add button while the tags wrap. A strut gives it the height
		 * of one row of tags, and the button is centered in it, so it aligns with
		 * the first row of tags (`frame` of the Input kata).
		 *
		 * The row of tags can fill the width up to the button. So the box keeps the
		 * touch gap of the row (`--touch-target-gap-x`) as its start margin, and caps
		 * the hit area of the button at that gap. Then the hit areas of the button and
		 * of the last remove button on the row do not overlap.
		 */
		add: {
			slots: {
				row: [flex.row, dan.gap.touch.tags.x, 'ms-(--touch-target-gap-x)'],
				/**
				 * The strut of `add.row`, in an inner slot as the row of tags is, with no
				 * width. A chip takes the height of its remove button and its pad
				 * (`py-ring-1`). The strut takes the same pad around the height of a
				 * bare icon button.
				 */
				strut: ['w-0 box-content py-ring-1', dan.size.button.row, belowXs.strut],
			},
		},
		// The text input keeps a width that a draft tag fits in: half of the frame,
		// or 160px when that is less. On one line, the tags shrink and scroll before
		// the input goes below this floor, so a typed draft does not scroll out of
		// view in a narrow box.
		input: 'min-w-[min(50%,--spacing(40))]',
	},
})
