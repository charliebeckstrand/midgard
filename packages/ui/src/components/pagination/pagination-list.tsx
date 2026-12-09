import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { MarkScope } from '../../primitives/mark'
import { k } from '../../recipes/kata/pagination'

/** Props for {@link PaginationList}: native `<ol>` attributes. */
export type PaginationListProps = ComponentProps<'ol'> & {
	/**
	 * Whether the mark of the current page moves: it travels to the next
	 * current page, and dips on a press. Set `false` to paint it at its page
	 * with no motion. Under reduced motion, it fades to the next item and does
	 * not travel.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
}

/**
 * Ordered list of pagination items; scopes the `Mark` of the current page, so it travels between siblings.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * Give a list of more than five pages a {@link PaginationPages}. It keeps seven slots at the
 * `sm` width of the {@link Pagination} container and above, and five slots below it.
 * Below the `2xs` width, the list shows only the current page.
 */
export function PaginationList({
	animate = true,
	className,
	children,
	...props
}: PaginationListProps) {
	return (
		<MarkScope animate={animate}>
			<ol data-slot="pagination-list" className={cn(k().list, className)} {...props}>
				{children}
			</ol>
		</MarkScope>
	)
}
