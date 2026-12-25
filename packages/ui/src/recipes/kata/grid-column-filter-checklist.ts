import { defineKata } from '../../core/recipe'
import { dan, iro, ji, narabi } from '../kiso'

const { text } = iro
const { flex } = narabi

export const k = defineKata({
	base: [flex.col, dan.gap.scale.md],
	slots: {
		// The count of the checked values, across from the button that clears them.
		summary: [flex.row, 'justify-between', dan.gap.scale.sm],
		status: [ji.size.sm, text.muted],
		// Each row is 44 px high, the floor of a hit area on a coarse pointer, and
		// the rows touch. So the hit areas of two rows do not overlap. A windowed
		// list counts the rows at the same pitch.
		list: ['gap-0', '[--list-row-gap:0px]', '[--list-row-content-height:2.75rem]'],
		// The label is no wider than its row, so its text can truncate.
		row: ['h-11', '**:data-[slot=label]:min-w-0 **:data-[slot=label]:max-w-full'],
		label: 'block',
		// The figures of the rows line up at the end of the list.
		count: [ji.size.sm, text.muted, 'tabular-nums'],
		// Stands in for the list when no value matches the search.
		empty: [text.muted, 'py-1'],
	},
})
