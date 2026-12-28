/**
 * Stacked layout kata: the unit of `StackedLayout`. `header` and `footer` keep
 * a fixed height. `stickyHeader` keeps the header at the top of the page. `body` is the main slot between them. It grows into the free
 * height of the layout, and the page scrolls. It is a flex column, so a child
 * that grows fills the free height of the body.
 */
import { defineKata, mode } from '../../core/recipe'

export const k = defineKata({
	slots: {
		header: {
			base: 'shrink-0',
			/** A header with `stickyHeader` takes the fill of the page, over the content that scrolls under it. */
			stickyHeader: {
				true: [
					'sticky top-0 z-20',
					...mode(
						'bg-(--surface-fill,var(--color-white))',
						'dark:bg-(--surface-fill,var(--color-zinc-950))',
					),
				],
				false: '',
			},
		},
		footer: 'shrink-0',
		body: 'relative flex-1 min-h-0 flex flex-col',
	},
})
