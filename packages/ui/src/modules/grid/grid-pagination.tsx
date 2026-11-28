'use client'

import { type SetStateAction, useId, useLayoutEffect, useRef } from 'react'
import {
	Pagination,
	PaginationGap,
	PaginationList,
	PaginationNext,
	PaginationPage,
	PaginationPrevious,
} from '../../components/pagination'
import { Select, SelectLabel, SelectOption } from '../../components/select'
import { cn } from '../../core/cn'
import type { IntlShape } from '../../primitives/intl/types'
import { useIntl } from '../../primitives/intl/use-intl'
import { k } from '../../recipes/kata/grid'
import { focusDropped } from '../../utilities/focus-dropped'
import { focusFromInput } from '../../utilities/last-input'
import { gridMessages } from './engine/grid-messages'
import { getVisiblePages } from './engine/grid-pagination-utilities'
import type { GridPaginationView } from './engine/grid-table/pagination-view'

/** Props for {@link GridPagination}. @internal */
type GridPaginationProps = {
	pagination: GridPaginationView
	/** The `aria-label` of the grid. The nav then has the name `<label> pagination`. */
	label?: string
	/**
	 * The `aria-labelledby` of the grid. The nav then refers to the same ids and
	 * to the word "pagination".
	 */
	labelledBy?: string
}

/**
 * The footer's row-range status: the 1-based slice shown on this page against
 * the known total (`1–10 of 47`), or `No rows` for an empty set. A bare page
 * marker stands in otherwise (`Page 3 of 5`, or `Page 3` for an unbounded server
 * feed whose total is unknown).
 *
 * @internal
 */
function pageStatus(
	intl: IntlShape,
	{
		from,
		to,
		rowCount,
		pageNumber,
		pageCount,
	}: {
		from: number
		to: number
		rowCount: number | undefined
		pageNumber: number
		pageCount: number
	},
): string {
	if (rowCount === 0) return intl.formatMessage(gridMessages.noRows)

	if (rowCount != null)
		return intl.formatMessage(gridMessages.rangeOf, { from, to, total: rowCount })

	if (pageCount > 0) {
		return intl.formatMessage(gridMessages.pageOf, { page: pageNumber, total: pageCount })
	}

	return intl.formatMessage(gridMessages.pageNumber, { page: pageNumber })
}

/**
 * Footer for a paginated {@link Grid}, laid out as one row of three zones: an
 * optional page-size picker at the start, the page navigation in the center,
 * and a row-range status at the end. All three are driven by the
 * {@link GridPaginationView} that the grid resolves. The
 * footer width, not the viewport, sets the layout. Below `@2xl` the numbered
 * pages hide, and a footer with no picker moves Previous/Next to the start. A
 * footer too narrow for the three zones wraps the zone that does not fit to a
 * second line.
 * Numbered pages render only when the total page count is known; an unbounded
 * server feed falls back to Previous/Next beside a "Page N" status.
 *
 * The name of the nav comes from the name of the grid, so two grids on one
 * page give two navs with different names. A grid with no name of its own
 * keeps the name "Pagination".
 *
 * @internal
 */
export function GridPagination({ pagination, label, labelledBy }: GridPaginationProps) {
	const intl = useIntl()

	const {
		pageIndex,
		pageSize,
		pageCount,
		rowCount,
		from,
		to,
		canPrevious,
		canNext,
		pageSizeOptions,
		setPageIndex,
		setPageSize,
	} = pagination

	const pageNumber = pageIndex + 1

	const knownPages = pageCount > 0

	const showPicker = pageSizeOptions != null && pageSizeOptions.length > 0

	// Hide the navigation for a single known page (or none); keep it for multiple
	// pages or an unbounded server feed (`pageCount` of -1).
	const showNav = pageCount !== 0 && pageCount !== 1

	const status = pageStatus(intl, { from, to, rowCount, pageNumber, pageCount })

	// The id of the word that follows the name of the grid in a composed name.
	const wordId = useId()

	const labelName = {
		'aria-label': label
			? intl.formatMessage(gridMessages.paginationOf, { grid: label })
			: intl.formatMessage(gridMessages.pagination),
	}

	const navName = labelledBy
		? { 'aria-label': undefined, 'aria-labelledby': `${labelledBy} ${wordId}` }
		: labelName

	// When a page change disables the control the user activated (reaching an
	// extent), or scrolls its number out of the window, the browser drops focus to
	// the body. Restore it to the current-page marker so focus stays in the nav
	// (WCAG 2.4.3 / 2.4.7). Scoped to user-driven changes via `restoreFrom`.
	const navRef = useRef<HTMLDivElement>(null)

	// The numbered pages, which hide below the `@2xl` footer width.
	const pagesRef = useRef<HTMLOListElement>(null)

	// Armed by a navigation the reader drives, with the page it leaves, and spent
	// by the first render on another page. That change can land a commit later,
	// when a controlled consumer sets the page in a transition or after a fetch. A
	// navigation onto the page already current changes no index, so it leaves the
	// latch unarmed.
	const restoreFrom = useRef<number | null>(null)

	const goToPage = (index: SetStateAction<number>) => {
		const next = typeof index === 'function' ? index(pageIndex) : index

		restoreFrom.current = next !== pageIndex ? pageIndex : null

		setPageIndex(index)
	}

	useLayoutEffect(() => {
		if (restoreFrom.current === null || restoreFrom.current === pageIndex) return

		restoreFrom.current = null

		const nav = navRef.current

		if (!nav) return

		const active = document.activeElement

		// Move only focus that the change dropped. That is the body, where a number
		// that scrolled out of the window leaves it, or a nav control that just
		// disabled, which cannot hold focus even if the browser's blur lags this
		// commit. Focus that the reader moved elsewhere stays there. A consumer can
		// reject a navigation, and the latch then waits for a later change; this
		// check keeps that change from pulling focus back into the nav.
		const dropped =
			focusDropped() ||
			(active instanceof HTMLButtonElement && active.disabled && nav.contains(active))

		if (!dropped) return

		// The current-page marker takes focus when it shows. Below `@2xl` the
		// numbered pages hide, so the enabled Previous or Next control takes it.
		// The query names those two controls, because the hidden pages also hold
		// enabled buttons, and a hidden button cannot take focus.
		const pages = pagesRef.current

		const target =
			pages && getComputedStyle(pages).display !== 'none'
				? pages.querySelector<HTMLElement>('[aria-current="page"]')
				: nav.querySelector<HTMLElement>(
						'[data-slot="pagination-previous"]:not(:disabled), [data-slot="pagination-next"]:not(:disabled)',
					)

		focusFromInput(target)
	}, [pageIndex])

	return (
		<div data-slot="grid-pagination" className={cn(k.footer.base)}>
			<div className={cn(k.footer.bar)}>
				<div className={cn(k.footer.controls.base, !showPicker && k.footer.controls.bare)}>
					{showPicker && (
						<Select<number>
							aria-label={intl.formatMessage(gridMessages.rowsPerPage)}
							value={pageSize}
							onValueChange={(value) => value != null && setPageSize(value)}
							displayValue={(value) => intl.formatMessage(gridMessages.perPage, { count: value })}
							placement="top-start"
						>
							{pageSizeOptions.map((option) => (
								<SelectOption key={option} value={option}>
									<SelectLabel>{intl.formatNumber(option)}</SelectLabel>
								</SelectOption>
							))}
						</Select>
					)}
				</div>

				{showNav && (
					<div ref={navRef} className={cn(k.footer.nav.base, !showPicker && k.footer.nav.bare)}>
						{labelledBy && (
							<span id={wordId} hidden>
								{intl.formatMessage(gridMessages.paginationWord)}
							</span>
						)}

						<Pagination className={cn(k.footer.pagination)} {...navName}>
							<PaginationPrevious
								aria-label={intl.formatMessage(gridMessages.previousPage)}
								onClick={() => goToPage((index) => index - 1)}
								disabled={!canPrevious}
							/>

							{knownPages && (
								<PaginationList ref={pagesRef} className={cn(k.footer.pages)}>
									{getVisiblePages(pageNumber, pageCount).map((item) =>
										typeof item === 'string' ? (
											<PaginationGap key={item} />
										) : (
											<PaginationPage
												key={item}
												current={item === pageNumber}
												onClick={() => goToPage(item - 1)}
											>
												{intl.formatNumber(item)}
											</PaginationPage>
										),
									)}
								</PaginationList>
							)}

							<PaginationNext
								aria-label={intl.formatMessage(gridMessages.nextPage)}
								onClick={() => goToPage((index) => index + 1)}
								disabled={!canNext}
							/>
						</Pagination>
					</div>
				)}

				{/* A polite live region so a page/range change is announced without moving
				    focus (WCAG 4.1.3); role="status" stays silent on the initial render. */}
				<p role="status" className={cn(k.footer.status)}>
					{status}
				</p>
			</div>
		</div>
	)
}
