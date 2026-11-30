/**
 * Stacked layout kata: the unit of `StackedLayout`. `body` is the main slot
 * between the header and the footer. It scrolls when a parent bounds the
 * height of the layout. It takes the place of the document, so it is not a
 * tab stop.
 */
import { defineKata } from '../../core/recipe'

export const k = defineKata({
	slots: {
		body: 'relative flex-1 min-h-0 overflow-y-auto print:overflow-visible',
	},
})
