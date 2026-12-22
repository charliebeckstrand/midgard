import type { ReactNode } from 'react'
import { hasContent } from '../../../../utilities/children'
import type { GridInfiniteScrollOptions } from '../../grid-data-types'
import type { GridPaginationOptions } from '../../types'

/**
 * Whether an `error` slot shows. `true` shows the default alert, and other
 * empty content (see `hasContent`) shows nothing. @internal
 */
export function hasErrorSlot(error: ReactNode): boolean {
	return error === true || hasContent(error)
}

/**
 * Whether the last load of more rows failed. A load in flight has not failed
 * yet, also while the consumer keeps the `error`, so the busy status says a
 * second failure again. @internal
 */
export function hasLoadMoreError(
	infiniteScroll: Pick<GridInfiniteScrollOptions, 'error' | 'loadingMore'> | null | undefined,
): boolean {
	return hasErrorSlot(infiniteScroll?.error) && !infiniteScroll?.loadingMore
}

/**
 * Validates the mutually-dependent grid props up front, throwing a pointed error
 * for a combination the grid can't render. Infinite scroll replaces the paged
 * footer, and it can't run over the own body of a master-detail grid.
 *
 * Kept off {@link GridData}'s cognitive-complexity budget. @internal
 */
export function assertProps(args: {
	infiniteScroll: GridInfiniteScrollOptions | undefined
	pagination: GridPaginationOptions | undefined
	expandable: boolean
}): void {
	if (args.infiniteScroll && args.pagination) {
		throw new Error(
			'<Grid> takes either `pagination` or `infiniteScroll`, not both. Infinite scroll replaces the paged footer.',
		)
	}

	if (args.infiniteScroll && args.expandable) {
		throw new Error(
			"<Grid> takes either `expandable` or `infiniteScroll`, not both. A master-detail grid renders its own body, which infinite scroll can't load into.",
		)
	}
}
