import { defineKata } from '../../core/recipe'
import { dan, narabi, omote } from '../kiso'

const { flex } = narabi
const { rail } = omote

export const k = defineKata({
	/** The `<fieldset>` of `FormFilters`: a column of its rows. */
	base: [flex.col, 'min-w-auto', dan.gap.scale.lg],
	slots: {
		row: {
			// An `equal` row shares its width among its fields.
			equal: { true: '*:flex-1', false: '' },
			// A field of a stack fills its column. The scroll container of a `rail` row
			// does not shrink its fields, so the row overflows and scrolls. While it
			// overflows, the edge with more fields behind it fades, and the row is a tab
			// stop with an inset ring. `:where` has no specificity, so a class of the
			// field wins.
			rail: { true: [...rail, '[:where(&>*)]:shrink-0'], false: '[:where(&>*)]:w-full' },
		},
	},
})
