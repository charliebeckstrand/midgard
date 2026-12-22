'use client'

import type { ReactNode, Ref, RefObject } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { dataAttr } from '../../core/data-attr'
import { useIntl } from '../../primitives/intl/context'
import { Mark, MarkScope } from '../../primitives/mark'
import type { PdfViewerVariants } from '../../recipes/kata/pdf-viewer'
import { k } from '../../recipes/kata/pdf-viewer'
import { getScroller } from '../../utilities/get-scroller'
import { rangeKeys } from '../../utilities/range-keys'
import { pdfViewerMessages } from './pdf-viewer-messages'

/** One entry in the thumbnail rail. @internal */
type PdfViewerThumbnailItem = {
	key: string | number
	pageNumber: number
	label: string
	thumbnail: string
	/** The width of the page over its height, where the page gives its size. */
	ratio?: number
}

// Stable keys for the skeleton tiles shown before the pages are known;
// the length is the placeholder count.
const PLACEHOLDER_KEYS = rangeKeys(6, 'placeholder')

/** Props for {@link PdfViewerThumbnailList}. @internal */
type PdfViewerThumbnailListProps = {
	items: PdfViewerThumbnailItem[]
	/**
	 * Whether the pages are on the way. A list with no items shows loading tiles then, and a
	 * message that there are no pages otherwise.
	 */
	loading: boolean
	/**
	 * Whether a render failed, so no more thumbnails are on the way. A tile with no thumbnail
	 * then keeps its skeleton, with no pulse.
	 */
	failed?: boolean
	/** The width over the height of a loading tile, and of a tile whose page gives no size. */
	defaultRatio: number
	safePage: number
	goToPage: (page: number) => void
	/** Ref attached to the current page's button so the rail keeps it in view. */
	scrollCurrentIntoView: Ref<HTMLButtonElement>
	/** Fired after a page is selected; the mobile Sheet uses it to close. */
	onSelect?: () => void
	/**
	 * Receives the 0-based indices of the tiles in or near view, whenever they change. The `src`
	 * path renders the thumbnails of those pages only.
	 */
	onVisibleChange?: ((indices: number[]) => void) | null
	/**
	 * Rail orientation: vertical sidebar list or multi-column grid.
	 * @defaultValue 'list'
	 */
	layout?: PdfViewerVariants['layout']
	/**
	 * Renders the mark of a tile after its page number, such as the badge with the number of
	 * search matches on a page. The button of the tile names `descriptionId` in
	 * `aria-describedby`, so the mark gives the element with that id. The caption of each tile
	 * then keeps the height of the mark, so a mark that comes or goes does not move the rail.
	 *
	 * @remarks A render function rather than a read of the search here. The mark reads the
	 * search in a leaf of its own, so a key that the reader types renders the marks and not the
	 * rail.
	 */
	marker?: (pageNumber: number, descriptionId: string) => ReactNode
}

/**
 * Finds the tiles of `list` that are in view, or within 200px of it, through one observer.
 *
 * @remarks One observer for the whole rail, not one for each tile. The root of the observer is
 * the scroll container of the rail, so a tile scrolled out of the rail is out of view, and the
 * 200px margin grows the rail. The root is inside the Sheet, so the slide of the Sheet does not
 * change what the observer sees.
 * Where nothing can observe (the server, and jsdom without a stub), every tile counts as in
 * view. The cleanup reports none to `onVisibleChange`, because a rail that unmounts or hides
 * shows nothing.
 * @returns The 0-based indices of the tiles in view, in order.
 * @internal
 */
function useVisibleTiles(
	list: RefObject<HTMLUListElement | null>,
	count: number,
	onVisibleChange: ((indices: number[]) => void) | null | undefined,
) {
	const [visible, setVisible] = useState<readonly number[]>([])

	useEffect(() => {
		const element = list.current

		if (!element || count === 0) return

		const report = (indices: number[]) => {
			setVisible(indices)

			onVisibleChange?.(indices)
		}

		if (typeof IntersectionObserver === 'undefined') {
			report(Array.from({ length: count }, (_, index) => index))

			return () => onVisibleChange?.([])
		}

		const seen = new Set<number>()

		// The root is the node that scrolls the tiles: the rail itself in the list
		// layout, and the body of the Sheet in the grid layout. A margin grows the
		// root only, and the scroller clips each tile before the margin of the
		// viewport can apply.
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					const index = Number((entry.target as HTMLElement).dataset.index)

					if (entry.isIntersecting) seen.add(index)
					else seen.delete(index)
				}

				report([...seen].sort((a, b) => a - b))
			},
			{ root: getScroller(element), rootMargin: '200px' },
		)

		for (const tile of element.querySelectorAll('[data-index]')) observer.observe(tile)

		return () => {
			observer.disconnect()

			onVisibleChange?.([])
		}
	}, [list, count, onVisibleChange])

	return visible
}

/**
 * The thumbnail rail shared by the sidebar and grid layouts. Renders skeleton
 * placeholders until the pages are known, then one button per page. A list with no
 * pages and no load on the way, such as after a load that failed, shows a muted
 * "No pages" message in place of the tiles. A page with no
 * thumbnail yet shows a skeleton in its frame. Every tile has its final box from the
 * first frame, so the rail does not move as the thumbnails land.
 * The current page is marked `aria-current` and receives the scroll-into-view
 * ref, so it stays visible as the document is paged.
 *
 * @internal
 */
export function PdfViewerThumbnailList({
	items,
	loading,
	failed = false,
	defaultRatio,
	safePage,
	goToPage,
	scrollCurrentIntoView,
	onSelect,
	onVisibleChange,
	layout = 'list',
	marker,
}: PdfViewerThumbnailListProps) {
	const listRef = useRef<HTMLUListElement>(null)

	// Scopes the ids of the descriptions. The sidebar and the Sheet can each hold a rail.
	const scope = useId()

	const intl = useIntl()

	const visible = useVisibleTiles(listRef, items.length, onVisibleChange)

	if (items.length === 0 && !loading) {
		// Not a list: a list of one message would read as a page.
		return (
			<p data-slot="pdf-viewer-thumbnails-empty" className={k({ layout }).thumbnails.empty}>
				{intl.formatMessage(pdfViewerMessages.noThumbnails)}
			</p>
		)
	}

	// While the list holds only the loading placeholders, it hides from
	// assistive tech as a whole. Empty items would read as a list of blank
	// entries, and a hidden item would give a wrong item count.
	const placeholdersOnly = items.length === 0

	return (
		<MarkScope orientation={layout === 'list' ? 'vertical' : undefined}>
			<ul
				ref={listRef}
				data-slot="pdf-viewer-thumbnails"
				aria-hidden={ariaAttr(placeholdersOnly)}
				className={k({ layout }).thumbnails.base}
			>
				{placeholdersOnly
					? PLACEHOLDER_KEYS.map((key) => (
							<li key={key}>
								{/* The box of a tile: a skeleton frame over a blank label line. */}
								<span
									aria-hidden="true"
									data-slot="pdf-viewer-thumbnail-placeholder"
									className={k().thumbnail.placeholder}
								>
									<span className={k().thumbnail.frame} style={{ aspectRatio: defaultRatio }}>
										<span className={k({ pulse: true }).thumbnail.skeleton} />
									</span>
									<span className={k().thumbnail.label}>{'\u00a0'}</span>
								</span>
							</li>
						))
					: null}

				{items.map((item) => {
					const isCurrent = item.pageNumber === safePage

					const descriptionId = `${scope}-${item.pageNumber}`

					return (
						<li key={item.key} data-index={item.pageNumber - 1}>
							<button
								ref={isCurrent ? scrollCurrentIntoView : undefined}
								type="button"
								data-slot="pdf-viewer-thumbnail"
								data-current={dataAttr(isCurrent)}
								aria-label={intl.formatMessage(pdfViewerMessages.goTo, { page: item.label })}
								aria-current={isCurrent ? 'page' : undefined}
								aria-describedby={marker ? descriptionId : undefined}
								className={k().thumbnail.base}
								onClick={() => {
									goToPage(item.pageNumber)

									onSelect?.()
								}}
							>
								<span
									className={k().thumbnail.frame}
									style={{ aspectRatio: item.ratio ?? defaultRatio }}
								>
									{item.thumbnail ? (
										<img
											src={item.thumbnail}
											alt=""
											// A tile in the view of the rail loads now. The browser decides a lazy load
											// from the place of the image in the viewport, and the Sheet moves that
											// place while it slides in. The observer of the rail is inside the Sheet,
											// so the slide does not change what it sees.
											loading={visible.includes(item.pageNumber - 1) ? 'eager' : 'lazy'}
											className={k().thumbnail.image}
										/>
									) : (
										<span
											data-slot="pdf-viewer-thumbnail-skeleton"
											className={
												k({ pulse: !failed && visible.includes(item.pageNumber - 1) }).thumbnail
													.skeleton
											}
										/>
									)}
									{isCurrent && <Mark className={k().thumbnail.mark} />}
								</span>
								<span className={k({ marked: marker !== undefined }).thumbnail.caption}>
									<span className={k().thumbnail.label}>{intl.formatNumber(item.pageNumber)}</span>
									{marker?.(item.pageNumber, descriptionId)}
								</span>
							</button>
						</li>
					)
				})}
			</ul>
		</MarkScope>
	)
}
