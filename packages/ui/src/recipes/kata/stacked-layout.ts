/**
 * Stacked layout kata: the unit of `StackedLayout`. `header` and `footer` keep
 * a fixed height. `body` is the main slot between them. It grows into the free
 * height of the layout, and the page scrolls. It is a flex column, so a child
 * that grows fills the free height of the body.
 */
import { defineKata } from '../../core/recipe'

export const k = defineKata({
	slots: {
		header: 'shrink-0',
		footer: 'shrink-0',
		body: 'relative flex-1 min-h-0 flex flex-col',
	},
})
