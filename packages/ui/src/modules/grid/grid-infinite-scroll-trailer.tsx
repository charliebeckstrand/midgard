'use client'

import { RotateCcw } from 'lucide-react'
import type { ReactElement, RefObject } from 'react'
import { isValidElement } from 'react'
import { IconButton } from '../../components/icon-button'
import { TableBody, TableCell } from '../../components/table'
import { Text } from '../../components/text'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/grid'
import { hasContent } from '../../utilities/children'
import { hasErrorSlot } from './engine/grid-data/guards'
import { gridMessages } from './engine/grid-messages'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import type { ResolvedInfiniteScroll } from './grid-data-resolvers'
import { GridSkeletonCells } from './grid-skeleton-cells'
import type { GridColumn } from './types'
import { useGridInfiniteScroll } from './use-grid-infinite-scroll'

/** The state that the infinite-scroll trailer shows, or `null` for none. @internal */
type GridTrailerState = 'error' | 'loading' | 'end' | null

/**
 * The state of the infinite-scroll trailer, in precedence order: a failed load,
 * a batch in flight with the loading indicator on, then the reached end with an
 * end message. @internal
 */
function trailerState(infiniteScroll: ResolvedInfiniteScroll): GridTrailerState {
	const { error, loadingMore, showLoadingIndicator, hasMore, endMessage } = infiniteScroll

	if (hasErrorSlot(error)) return 'error'

	if (loadingMore && showLoadingIndicator) return 'loading'

	if (!hasMore && hasContent(endMessage)) return 'end'

	return null
}

/**
 * Whether the trailer is a row of the grid that the row count holds. A message
 * row (the error or the end) is a row when the loaded rows are the whole set,
 * so it is the last row before the grand total. While more rows remain, the
 * count is the server total or unknown, and the message row is not a member of
 * that set. The loading row is `aria-hidden` filler, so it is never a row.
 *
 * @internal
 */
export function trailerCounted(infiniteScroll: ResolvedInfiniteScroll | null): boolean {
	if (!infiniteScroll || infiniteScroll.hasMore) return false

	const state = trailerState(infiniteScroll)

	return state === 'error' || state === 'end'
}

/** Props for {@link GridInfiniteScrollTrailer}. @internal */
type GridInfiniteScrollTrailerProps<T> = {
	infiniteScroll: ResolvedInfiniteScroll
	columns: GridColumn<T>[]
	/** Frozen-column controls, so the pending row's skeleton cells stick like the loaded rows'. `null` when none. */
	pinning: GridColumnPinning | null
	/** The `aria-rowindex` after the last loaded row. A message row takes it while the row count holds the row. */
	ariaRowIndex: number
}

/**
 * The single trailing row below the loaded rows for the infinite-scroll terminal
 * states, resolved in precedence order:
 *
 * - a failed load (`error`) shows a `Text tone="error"` message, and `true`
 *   shows the default "load failed" message. While more rows remain, a Retry
 *   button before the message calls `onLoadMore`. An `error` element renders with
 *   no button, because it can hold a retry control of its own;
 * - an in-flight batch shows the opt-in loading indicator: the custom
 *   `loadingIndicator`, else a per-column skeleton run;
 * - the reached end (`hasMore` false) shows the muted `endMessage`.
 *
 * The skeleton run mirrors the initial loading skeleton. The trailer is `null`
 * for the common mid-scroll case, where none applies. The loading row stays
 * `aria-hidden` filler (the busy status announces the grown total), while the
 * message rows carry real text and stay in the tree. A message row that the
 * row count holds (see {@link trailerCounted}) takes the next `aria-rowindex`.
 *
 * @internal
 */
export function GridInfiniteScrollTrailer<T>({
	infiniteScroll,
	columns,
	pinning,
	ariaRowIndex,
}: GridInfiniteScrollTrailerProps<T>): ReactElement | null {
	const intl = useIntl()

	const { error, endMessage, loadingIndicator, loadingMore, hasMore, onLoadMore } = infiniteScroll

	const state = trailerState(infiniteScroll)

	const colSpan = columns.length

	const index = trailerCounted(infiniteScroll) ? ariaRowIndex : undefined

	if (state === 'error') {
		const retry = hasMore && !isValidElement(error)

		return (
			<tr data-slot="grid-load-error" aria-rowindex={index}>
				<TableCell colSpan={colSpan}>
					<div className={cn(k.loadError)}>
						{retry && (
							<IconButton
								variant="flush"
								size="sm"
								aria-label={intl.formatMessage(gridMessages.loadRetry)}
								icon={RotateCcw}
								tooltip
								loading={loadingMore}
								// A retry writes no field, so a locked scope leaves it live.
								lockable={false}
								onClick={() => onLoadMore()}
							/>
						)}
						<Text tone="error">
							{error === true ? intl.formatMessage(gridMessages.loadFailed) : error}
						</Text>
					</div>
				</TableCell>
			</tr>
		)
	}

	if (state === 'loading') {
		return (
			// biome-ignore lint/a11y/noAriaHiddenOnFocusable: a non-focusable pending-state filler row that must not be exposed as a data row
			<tr data-slot="grid-loading-more" aria-hidden="true">
				{hasContent(loadingIndicator) ? (
					<td colSpan={colSpan}>{loadingIndicator}</td>
				) : (
					<GridSkeletonCells columns={columns} pinning={pinning} />
				)}
			</tr>
		)
	}

	if (state === 'end') {
		return (
			<tr data-slot="grid-load-end" aria-rowindex={index}>
				<TableCell colSpan={colSpan}>
					<Text tone="muted">{endMessage}</Text>
				</TableCell>
			</tr>
		)
	}

	return null
}

/** The row keys of a view with no row. @internal */
const NO_KEYS: readonly (string | number)[] = []

/**
 * The part of an infinite-scroll body that stays while the body shows no row.
 * A client search or filter can hide each loaded row, and a later batch can
 * hold a match, so the viewport fill goes on. The trailer shows a failed load
 * and a batch in flight. The empty slot already tells of a set with no row, so
 * the end message stays out.
 *
 * @internal
 */
export function GridInfiniteScrollEmpty<T>({
	loadedCount,
	scrollRef,
	infiniteScroll,
	...trailer
}: GridInfiniteScrollTrailerProps<T> & {
	/** The count of the loaded rows, which a client search or filter hides. */
	loadedCount: number
	scrollRef: RefObject<HTMLDivElement | null>
}) {
	useGridInfiniteScroll({
		lastRenderedIndex: -1,
		rowKeys: NO_KEYS,
		loadedCount,
		infiniteScroll,
		scrollRef,
	})

	return (
		<TableBody>
			<GridInfiniteScrollTrailer<T>
				{...trailer}
				infiniteScroll={{ ...infiniteScroll, endMessage: undefined }}
			/>
		</TableBody>
	)
}
