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
		...mode(
			'group-data-editing/combobox:only-of-type:bg-zinc-950/5',
			'dark:group-data-editing/combobox:only-of-type:bg-white/5',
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
