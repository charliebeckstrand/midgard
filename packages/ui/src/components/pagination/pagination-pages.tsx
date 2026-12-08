import type { ReactElement, ReactNode } from 'react'
import { Fragment, cloneElement, isValidElement } from 'react'
import { PaginationGap } from './pagination-gap'
import { pageSlots } from './pagination-slots'

/** Props for {@link PaginationPages}: the current page, the count of pages, and the render function of a page. */
export type PaginationPagesProps = {
	/** The current page, from 1. */
	page: number
	/** The count of pages. */
	count: number
	/** Renders the control of one page, a {@link PaginationPage}, from its number. */
	children: (page: number) => ReactNode
}

/**
 * The window of pages in a {@link PaginationList}. It keeps a fixed count of
 * slots: the first and the last page, the current page and its siblings, and a
 * {@link PaginationGap} for each skipped run. Thus the ends of the row do not
 * move while the current page changes.
 *
 * @remarks
 * The window has seven slots at the `sm` width of the {@link Pagination}
 * container and above, and five slots below it. Each page shows when the count
 * fits the window. The list renders the slots of the two windows. CSS shows one
 * window at each width, so the server render agrees with the first paint.
 * A slot of one window only carries `data-width`, which the list reads.
 */
export function PaginationPages({ page, count, children }: PaginationPagesProps) {
	return pageSlots(page, count).map(({ key, width }) => {
		if (typeof key === 'string') return <PaginationGap key={key} data-width={width} />

		const node = children(key)

		return (
			<Fragment key={key}>
				{width && isValidElement(node)
					? cloneElement(node as ReactElement<{ 'data-width'?: string }>, { 'data-width': width })
					: node}
			</Fragment>
		)
	})
}
