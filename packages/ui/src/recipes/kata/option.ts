import { defineKata, mode } from '../../core/recipe'
import { dan, narabi, zu } from '../kiso'
import { item } from '../kumi/item'

const { flex } = narabi

export const k = defineKata({
	extends: item,
	base: [
		'grid w-full items-baseline',
		// The check column is as wide as the check, which takes the step of the nearest
		// scope. The check of a row that is not selected is invisible, so it keeps the
		// column.
		'grid-cols-[1fr_auto]',
		// Gap, padding, and text follow the nearest density scope.
		dan.gap.option,
		dan.space.option.x,
		dan.space.option.y,
		dan.text.body,
		// Enter picks the one option of a filtered Combobox with no highlight, so that
		// option takes the wash. `VirtualOptions` puts each option in a row of its own
		// and gives it the size of the list, so that size must be 1 too. The condition
		// is on the option: one on a parent restyles the page below each element that
		// becomes the first or the last child.
		...mode(
			'group-data-editing/combobox:only-of-type:[&:not([aria-setsize]:not([aria-setsize="1"]))]:bg-zinc-950/5',
			'dark:group-data-editing/combobox:only-of-type:[&:not([aria-setsize]:not([aria-setsize="1"]))]:bg-white/5',
		),
	],
	slots: {
		content: [flex.row, 'min-w-0', narabi.item, dan.gap.optionMark],
		label: 'group-data-selected/option:font-bold',
		// The description is one step below the body text of the row.
		description: dan.text.small,
		/**
		 * The selected-state check icon: its color and its size. The size is the
		 * glyph size of each step. The check of a row that is not selected is
		 * invisible, so it keeps its column. Under forced colors, the row does not
		 * adjust its colors, so the check takes the text color of the row:
		 * `CanvasText` at rest, and `HighlightText` on a roved or focused row.
		 */
		check: [
			'relative invisible shrink-0 self-center group-data-selected/option:visible',
			...zu.marker.green,
			'forced-colors:text-inherit',
			dan.size.check.box,
		],
	},
})
