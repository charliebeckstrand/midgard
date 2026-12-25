'use client'

import { useComposedRefs } from 'motion/react'
import type { ReactNode } from 'react'
import { useRef } from 'react'
import { useHydrated } from '../../hooks/use-hydrated'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/pdf-viewer'
import { usePdfViewerContext } from './context'
import { pageLabel } from './pdf-viewer-messages'
import { PdfViewerPageView } from './pdf-viewer-page-view'
import type { PdfViewerSlot, PdfViewerTextItem } from './types'
import { usePdfViewerPageLayout } from './use-pdf-viewer-page-layout'
import { usePdfViewerVisiblePages } from './use-pdf-viewer-visible-pages'

/** Props for {@link PdfViewerColumn}. @internal */
type PdfViewerColumnProps = {
	/** The OCR text of the consumer, if any. */
	data: readonly PdfViewerTextItem[] | undefined
	/** The `src` that the viewer loads, or `undefined` when the consumer gives `pages`. */
	src: string | undefined
	/** The failure of a page that did not render, in place of the current page. */
	failure: ReactNode
}

/** The frame of a page in the column, which sizes it. */
const FILL = { width: '100%', height: '100%' }

/**
 * The pages of a continuous scroll, in one column.
 *
 * @remarks Each page has a box of its final size from the first paint, because CSS sizes it. So a
 * scroll moves nothing, and a long document costs one empty box for each page out of view. Only
 * the pages in or near the view, and the current page, mount their image and their layers.
 *
 * Server markup cannot scroll to a later page, so it starts at the current page. The render after the
 * hydration adds the pages before it, and {@link usePdfViewerScroll} keeps the current page in place.
 * @internal
 */
export function PdfViewerColumn({ data, src, failure }: PdfViewerColumnProps) {
	const { pages, safePage, columnRef, showPages } = usePdfViewerContext()

	const listRef = useRef<HTMLDivElement>(null)

	const composedRef = useComposedRefs(listRef, columnRef)

	const keys = pages.map((page, index) => page.id ?? index)

	const visible = usePdfViewerVisiblePages(listRef, keys, showPages)

	const hydrated = useHydrated()

	return (
		<div ref={composedRef} data-slot="pdf-viewer-column" className={k().viewport.column}>
			{pages.map((page, index) => {
				if (!hydrated && index < safePage - 1) return null

				const current = index === safePage - 1

				return (
					<PdfViewerColumnPage
						key={keys[index]}
						page={page}
						pageNumber={index + 1}
						near={current || visible.includes(index)}
						failure={current ? failure : null}
						data={data}
						src={src}
					/>
				)
			})}
		</div>
	)
}

/** Props for {@link PdfViewerColumnPage}. @internal */
type PdfViewerColumnPageProps = PdfViewerColumnProps & {
	page: PdfViewerSlot
	pageNumber: number
	/** Whether the page is in or near the view, so that it mounts its image and its layers. */
	near: boolean
}

/**
 * The box of one page in the column.
 *
 * @remarks The box stays mounted while the page in it comes and goes, because the observer of the
 * column watches it. An empty box has the name of its page, so a screen reader finds each page, and
 * a move to it scrolls it into view.
 * @internal
 */
function PdfViewerColumnPage({
	page,
	pageNumber,
	near,
	failure,
	data,
	src,
}: PdfViewerColumnPageProps) {
	const { scale } = usePdfViewerPageLayout(page, pageNumber)

	const intl = useIntl()

	const blank = (
		<div
			role="img"
			aria-label={pageLabel(intl, page, pageNumber)}
			className={k().viewport.page.blank}
		/>
	)

	return (
		<div data-index={pageNumber - 1} className="relative shrink-0" style={scale.frame}>
			{near ? (
				<PdfViewerPageView
					page={page}
					pageNumber={pageNumber}
					standIn={failure ?? blank}
					data={data}
					src={src}
					frameStyle={FILL}
				/>
			) : (
				blank
			)}
		</div>
	)
}
