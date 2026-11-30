import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { ActiveIndicatorScope } from '../../primitives/active-indicator/active-indicator'
import { k } from '../../recipes/kata/pagination'

/** Props for {@link PaginationList}: native `<ol>` attributes. */
export type PaginationListProps = ComponentProps<'ol'>

/**
 * Ordered list of pagination items; establishes an active-indicator scope so the current page animates between siblings.
 *
 * @remarks
 * Below the `sm` width of the {@link Pagination} container, the list shows the current page and
 * the two items on each side of it. Below the `2xs` width, it shows only the current page.
 */
export function PaginationList({ className, children, ...props }: PaginationListProps) {
	return (
		<ActiveIndicatorScope>
			<ol data-slot="pagination-list" className={cn(k().list, className)} {...props}>
				{children}
			</ol>
		</ActiveIndicatorScope>
	)
}
