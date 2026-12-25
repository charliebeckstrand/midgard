import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { Dialog, DialogBody, DialogPanel } from '../../components/dialog'
import type { PdfViewerHighlight, PdfViewerPage, PdfViewerProps } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import { usePdfViewerHighlightsContext } from '../../components/pdf-viewer/context'
import {
	documentCacheState,
	ensureDocumentLoad,
	resetDocumentCache,
	subscribeDocument,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import { PdfViewerHighlightsProvider } from '../../components/pdf-viewer/pdf-viewer-highlights-provider'
import { PdfFetchError } from '../../components/pdf-viewer/pdf-viewer-load-error'
import { PdfViewerPageImage } from '../../components/pdf-viewer/pdf-viewer-page-image'
import { PdfViewerThumbnailList } from '../../components/pdf-viewer/pdf-viewer-thumbnail-list'
import {
	downloadPdf,
	pdfNameFromSrc,
	printPdf,
} from '../../components/pdf-viewer/pdf-viewer-utilities'
import { PdfViewerZoomControls } from '../../components/pdf-viewer/pdf-viewer-zoom-controls'
import type { PdfViewerFit, PdfViewerSlot } from '../../components/pdf-viewer/types'
import { Toolbar } from '../../components/toolbar'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../utilities/media-query'
import { BREAKPOINT_WIDTHS } from '../../utilities/responsive'
import {
	act,
	allBySlot,
	attach,
	bySlot,
	deferred,
	expectAnnouncement,
	fireEvent,
	flushAnnouncer,
	getSlot,
	liveRegion,
	mouseClick,
	noop,
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
} from '../helpers'
import { captureAppended } from '../helpers/capture-appended'
import { serverMarkup } from '../helpers/hydrate'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

beforeEach(() => {
	// Defaults to an expanded viewport so the thumbnail rail renders, and drives
	// the default `thumbnails` through matchMedia because the real
	// `useResponsiveValue` path is the behavior under test. Keyed off the scale rather than a literal, so the two cannot drift.
	stubMatchMedia((query) => query === `(min-width: ${BREAKPOINT_WIDTHS.lg})`)
})

const pages: PdfViewerPage[] = [
	{ id: 'a', src: 'page-1.png', label: 'Page 1' },
	{ id: 'b', src: 'page-2.png', label: 'Page 2' },
	{ id: 'c', src: 'page-3.png', label: 'Page 3' },
]

describe('PdfViewer', () => {
	it('renders with data-slot="pdf-viewer"', () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		const el = bySlot(container, 'pdf-viewer')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('SECTION')
	})

	it('renders the active page image with the first page by default', () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		const viewport = bySlot(container, 'pdf-viewer-viewport')

		const img = viewport?.querySelector('img')

		expect(img).toHaveAttribute('src', 'page-1.png')

		expect(img).toHaveAttribute('alt', 'Page 1')
	})

	// A screen reader reads "of 3", not "slash 3".
	it('reads the page count as "of" the total', () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		const total = getSlot(container, 'pdf-viewer-page-total')

		// The visible count is hidden from assistive tech, and the hidden text reads the whole
		// phrase, so a language can put the count where its grammar wants it.
		expect(total.querySelector('[aria-hidden="true"]')).toHaveTextContent(/^3$/)

		expect(total.querySelector('.sr-only')).toHaveTextContent(/^of 3$/)

		expect(total.previousElementSibling).toHaveTextContent('/')

		expect(total.previousElementSibling).toHaveAttribute('aria-hidden', 'true')
	})

	it('names the thumbnail sidebar by its "Pages" header', () => {
		renderUI(<PdfViewer pages={pages} />)

		expect(screen.getByRole('navigation', { name: 'Pages' })).toHaveAttribute(
			'data-slot',
			'pdf-viewer-sidebar',
		)
	})

	// One anchor for each node. The status anchor names the live region, not the toolbar count.
	it('anchors the page status on the live region alone', () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		const status = allBySlot(container, 'pdf-viewer-page-status')

		expect(status).toHaveLength(1)

		expect(status[0]).toHaveTextContent('Page 1 of 3')

		expect(allBySlot(container, 'pdf-viewer-page-total')).toHaveLength(1)
	})

	it('renders a thumbnail per page in the sidebar', () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		expect(allBySlot(container, 'pdf-viewer-thumbnail')).toHaveLength(3)
	})

	it('marks the current thumbnail with data-current', () => {
		const { container } = renderUI(<PdfViewer pages={pages} defaultPage={2} />)

		const thumbnails = allBySlot(container, 'pdf-viewer-thumbnail')

		expect(thumbnails[0]).not.toHaveAttribute('data-current')

		expect(thumbnails[1]).toHaveAttribute('data-current')
	})

	it('gives the thumbnail rail one Tab stop, on the current page', async () => {
		const { container } = renderUI(<PdfViewer pages={pages} defaultPage={2} />)

		const thumbnails = allBySlot(container, 'pdf-viewer-thumbnail')

		await waitFor(() => expect(thumbnails.map((el) => el.tabIndex)).toEqual([-1, 0, -1]))
	})

	it('changes pages when a thumbnail is clicked', () => {
		const onPageChange = vi.fn()

		const { container } = renderUI(<PdfViewer pages={pages} onPageChange={onPageChange} />)

		const thumbnails = allBySlot(container, 'pdf-viewer-thumbnail')

		fireEvent.click(thumbnails[2] as HTMLElement)

		expect(onPageChange).toHaveBeenCalledWith(3)
	})

	it('shows the current page in the page selector', () => {
		const { container } = renderUI(<PdfViewer pages={pages} defaultPage={2} />)

		expect(bySlot(container, 'listbox-button')).toHaveTextContent('2')
	})

	it('disables zoom in at the maximum', () => {
		renderUI(<PdfViewer pages={pages} defaultZoom={4} />)

		expect(screen.getByLabelText('Zoom in')).toHaveAttribute('aria-disabled', 'true')
	})

	it('disables zoom out at the minimum', () => {
		renderUI(<PdfViewer pages={pages} defaultZoom={0.5} />)

		expect(screen.getByLabelText('Zoom out')).toHaveAttribute('aria-disabled', 'true')
	})

	it('keeps the focus on a zoom button that its press disables', () => {
		renderUI(<PdfViewer pages={pages} defaultZoom={2} />)

		const zoomIn = screen.getByLabelText('Zoom in')

		act(() => zoomIn.focus())

		fireEvent.click(zoomIn)

		expect(zoomIn).toHaveAttribute('aria-disabled', 'true')

		expect(zoomIn).toBeEnabled()

		expect(zoomIn).toHaveFocus()
	})

	it('rotates the active page in 90 degree steps', async () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		const img = present<HTMLImageElement>(
			getSlot(container, 'pdf-viewer-viewport').querySelector('img'),
			'img',
		)

		const user = setupUser()

		expect(img.style.transform).toContain('rotate(0deg)')

		await user.click(screen.getByLabelText('Rotate'))

		expect(img.style.transform).toContain('rotate(90deg)')
	})

	it('hides download and print actions when no src is provided', () => {
		renderUI(<PdfViewer pages={pages} />)

		expect(screen.queryByLabelText('Download')).not.toBeInTheDocument()

		expect(screen.queryByLabelText('Print')).not.toBeInTheDocument()
	})

	it('triggers a download when the Download button is clicked', () => {
		const anchor = captureAppended(() => {
			renderUI(<PdfViewer pages={pages} src="/sample.pdf" filename="doc.pdf" />)

			fireEvent.click(screen.getByLabelText('Download'))
		}, 'a')

		expect(anchor.href).toContain('/sample.pdf')

		expect(anchor.download).toBe('doc.pdf')
	})

	it('triggers a print iframe when the Print button is clicked', () => {
		const iframe = captureAppended(() => {
			renderUI(<PdfViewer pages={pages} src="/sample.pdf" />)

			fireEvent.click(screen.getByLabelText('Print'))
		}, 'iframe')

		expect(iframe.src).toContain('/sample.pdf')
	})

	// A document with no page has nothing to control, so the viewer shows only the message.
	it('renders an empty state with no toolbar when there are no pages', () => {
		const { container } = renderUI(<PdfViewer pages={[]} />)

		expect(bySlot(container, 'pdf-viewer-pane')).toHaveTextContent('No pages to display')

		expect(screen.queryByRole('toolbar', { name: 'PDF controls' })).toBeNull()
	})

	/*
	 * The load starts in an effect, so the server render and the first client render of a cold
	 * `src` see no pages and no load. Asserted on the server render: no effect runs there, so it
	 * is the one frame nothing can repair.
	 */
	it('paints the loading placeholder, not the empty state, before a src load starts', () => {
		const html = renderToString(<PdfViewer src="/cold.pdf" />)

		expect(html).toContain('aria-label="Loading PDF"')

		expect(html).not.toContain('No pages to display')
	})

	/*
	 * The page count arrives with the document. The server paint of a `src` has no count, so it
	 * paints the open rail with its loading tiles and the toggle beside it. The loaded viewer has
	 * the same layout, and the page does not shift when the document lands.
	 */
	it('paints the open rail and its toggle before a src load starts', () => {
		const markup = serverMarkup(<PdfViewer src="/cold.pdf" />)

		expect(getSlot(markup, 'pdf-viewer-sidebar')).not.toHaveAttribute('inert')

		expect(
			markup.querySelectorAll('[data-slot="pdf-viewer-thumbnail-placeholder"]'),
		).not.toHaveLength(0)

		expect(markup.querySelector('button[aria-label="Hide thumbnails"]')).not.toBeNull()
	})

	/*
	 * The server markup does not open the file. A `pageSize` gives the size of the page, so the
	 * first paint reserves the box of the opened document, and the thumbnails that load take its ratio.
	 */
	it('reserves the box and the loading tiles of pageSize before a src load starts', () => {
		const markup = serverMarkup(
			<PdfViewer src="/cold.pdf" pageSize={{ width: 842, height: 595 }} />,
		)

		const pane = getSlot(markup, 'pdf-viewer-pane')

		expect(pane.style.aspectRatio).toBe('842 / 595')

		const tile = markup.querySelector<HTMLElement>(
			'[data-slot="pdf-viewer-thumbnail-placeholder"] > span',
		)

		expect(tile?.getAttribute('style')).toBe(`aspect-ratio:${842 / 595}`)
	})

	/*
	 * CSS sizes the page, so the server paints it at its final size. A size that the server
	 * measured would be in px, and the page would wait for the measurement of the client.
	 */
	it('paints a page of known size on the server, in container units', () => {
		const markup = serverMarkup(
			<PdfViewer pages={[{ src: 'page-1.png', label: 'Page 1', width: 816, height: 1056 }]} />,
		)

		const frame = present(markup.querySelector('div[data-slot="pdf-viewer-page-frame"]'), 'frame')

		// The CSSOM simplifies the `calc()`: the width is the smaller of the container width and
		// the container height times the page ratio.
		expect(frame.style.width).toMatch(/^min\(100cqw, [\d.]+cqh\)$/)

		const img = present<HTMLImageElement>(frame.querySelector('img'), 'img')

		expect(img.style.width).toBe('100cqw')

		expect(img.style.visibility).not.toBe('hidden')
	})

	/*
	 * A narrow bar scrolls. A page navigation that arrived with the document pushed the zoom
	 * and the actions after it along the bar. The server paint has the navigation, with the page
	 * that the viewer asks for and a count of one digit, under one skeleton for the group.
	 */
	it('paints the page navigation with the asked page before a src load starts', () => {
		const markup = serverMarkup(<PdfViewer src="/cold.pdf" defaultPage={3} />)

		const navigation = markup.querySelector('[aria-label="Page navigation"]')

		expect(navigation).not.toBeNull()

		expect(navigation?.querySelector('[aria-label="Current page"]')).toHaveTextContent('3')

		// One skeleton covers the whole group, and the group holds one digit in place of the count.
		expect(navigation?.querySelectorAll('[data-slot="placeholder"]')).toHaveLength(1)

		expect(getSlot(markup, 'pdf-viewer-page-total')).toHaveTextContent(/^\d$/)
	})

	/*
	 * The server reads `thumbnails` at the widest breakpoint, so it renders the rail at each
	 * width. The classes of the default layout show the rail and its glyph from `lg` only, and
	 * the Sheet glyph below it, so a phone paints no rail before the hydration.
	 */
	it('paints the rail and the toggle glyphs for the layout at each width before hydration', () => {
		const markup = serverMarkup(<PdfViewer pages={pages} />)

		expect(getSlot(markup, 'pdf-viewer-sidebar')).toHaveClass('hidden', 'lg:flex')

		const [rail, sheet] = markup.querySelectorAll('button[aria-label="Hide thumbnails"] svg')

		expect(rail).toHaveClass('hidden', 'lg:block')

		expect(sheet).toHaveClass('block', 'lg:hidden')
	})

	// The canvas takes the size of its bitmap. A new bitmap sizes it again, and an unmount
	// frees the backing store.
	it('sizes the page canvas to each bitmap and zeroes it on unmount', () => {
		const page = (width: number, height: number): PdfViewerSlot => ({
			id: 1,
			src: '',
			label: 'Page 1',
			width,
			height,
			bitmap: { width, height, close: vi.fn() } as unknown as ImageBitmap,
		})

		const { container, rerender, unmount } = renderUI(
			<PdfViewerPageImage page={page(918, 1188)} alt="Page 1" />,
		)

		const canvas = container.querySelector('canvas')

		expect([canvas?.width, canvas?.height]).toEqual([918, 1188])

		rerender(<PdfViewerPageImage page={page(459, 594)} alt="Page 1" />)

		expect(container.querySelector('canvas')).toBe(canvas)

		expect([canvas?.width, canvas?.height]).toEqual([459, 594])

		unmount()

		expect([canvas?.width, canvas?.height]).toEqual([0, 0])
	})

	// Each case here seeds the shared document cache, so the hooks empty it before and after.
	describe('from the document cache', () => {
		beforeEach(() => {
			resetDocumentCache()
		})

		afterEach(() => {
			resetDocumentCache()
		})

		/*
		 * The document opens before its pages render: the load publishes a slot for each page,
		 * then the rendered pages. It is seeded through the cache's own seam and held open, so
		 * the render sees a document that is part way in.
		 */
		function openPartial(src: string) {
			let finish = () => {}

			ensureDocumentLoad(src, (report) => {
				report.open(
					[1, 2, 3].map((id) => ({
						id,
						src: '',
						label: `Page ${id}`,
						width: 918,
						height: 1188,
					})),
				)

				report.page({ id: 1, src: 'page-1.png', label: 'Page 1', width: 918, height: 1188 }, 0)

				return new Promise<void>((resolve) => {
					finish = resolve
				})
			})

			return () => act(async () => finish())
		}

		// A load that fails keeps the layout of the loading viewer, so nothing jumps: the bar
		// with its controls disabled, the rail with its header, and the frame of the page.
		it('keeps the toolbar, the rail, and the frame of the page when the load fails', async () => {
			ensureDocumentLoad('/missing.pdf', () => Promise.reject(new PdfFetchError(404)))

			const { container } = renderUI(<PdfViewer src="/missing.pdf" />)

			await act(async () => {})

			expect(screen.getByRole('toolbar', { name: 'PDF controls' })).toBeInTheDocument()

			expect(screen.getByLabelText('Rotate')).toHaveAttribute('aria-disabled', 'true')

			// No pages are on the way, so the rail says so in place of its tiles.
			expect(allBySlot(container, 'pdf-viewer-thumbnail-placeholder')).toHaveLength(0)

			const sidebar = screen.getByRole('navigation', { name: 'Pages' })

			expect(getSlot(sidebar, 'pdf-viewer-thumbnails-empty')).toHaveTextContent('No pages')

			// No page count is on the way, so the page navigation shows no skeleton.
			const navigation = screen.getByRole('group', { name: 'Page navigation' })

			expect(bySlot(navigation, 'placeholder')).toBeNull()

			const failure = getSlot(container, 'pdf-viewer-load-failure')

			expect(failure.closest('[data-slot="pdf-viewer-page-frame"]')).not.toBeNull()

			const alert = screen.getByRole('alert')

			expect(alert).toHaveTextContent("Couldn't load this PDF")

			expect(alert).toHaveTextContent('The file was not found.')

			expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()

			// A missing file does not open in a new tab either.
			expect(screen.queryByRole('link', { name: 'Open file' })).toBeNull()
		})

		// A failed load has no document for a toggle to act on, so no toggle shows as pressed.
		it.each([
			{ control: 'highlight overlay', name: 'Highlights' },
			{ control: 'magnifier', name: 'Magnifier' },
		])('shows the $control toggle unpressed when the load fails', async ({ name }) => {
			ensureDocumentLoad('/missing.pdf', () => Promise.reject(new PdfFetchError(404)))

			renderUI(
				<PdfViewer
					src="/missing.pdf"
					magnifier
					highlights={highlights}
					onActiveHighlightIdChange={noop}
				/>,
			)

			await act(async () => {})

			const toggle = screen.getByRole('button', { name })

			expect(toggle).toBeUnpressed()

			expect(toggle).toHaveAttribute('data-variant', 'plain')
		})

		/** Opens `src` with three pages, the first with its raster. Then a later render fails. */
		async function openThenFail(src: string) {
			ensureDocumentLoad(src, (report) => {
				report.open(
					[1, 2, 3].map((id) => ({ id, src: '', label: `Page ${id}`, width: 918, height: 1188 })),
				)

				report.page({ id: 1, src: 'page-1.png', label: 'Page 1', width: 918, height: 1188 }, 0)

				return Promise.reject(new Error('bad page'))
			})

			await act(async () => {})

			// A document that failed with pages loads again unless a viewer holds it.
			onTestFinished(subscribeDocument(src, () => {}))
		}

		// The document is open and the page on screen keeps its regions and its lens.
		it.each([
			{ control: 'highlight overlay', name: 'Highlights' },
			{ control: 'magnifier', name: 'Magnifier' },
			{ control: 'fit to width', name: 'Fit to width' },
		])(
			'keeps the state of the $control toggle when a render fails after the open',
			async ({ name }) => {
				await openThenFail('/opened.pdf')

				renderUI(
					<PdfViewer
						src="/opened.pdf"
						fit="width"
						fitToWidth
						magnifier
						highlights={highlights}
						onActiveHighlightIdChange={noop}
					/>,
				)

				const toggle = screen.getByRole('button', { name })

				expect(toggle).toBePressed()

				fireEvent.click(toggle)

				expect(toggle).toBeUnpressed()
			},
		)

		// The queue stops at the failure, so no thumbnail is on the way.
		it('stops the pulse of the thumbnail skeletons when a render fails after the open', async () => {
			const rendering = deferred()

			ensureDocumentLoad('/opened.pdf', (report) => {
				report.open([1, 2].map((id) => ({ id, src: '', width: 918, height: 1188 })))

				return rendering.promise
			})

			const { container } = renderUI(<PdfViewer src="/opened.pdf" />)

			const skeletons = () => allBySlot(container, 'pdf-viewer-thumbnail-skeleton')

			await waitFor(() => expect(skeletons()[0]).toHaveClass('motion-safe:animate-pulse'))

			await act(async () => rendering.reject(new Error('bad page')))

			expect(skeletons()).toHaveLength(2)

			for (const skeleton of skeletons()) {
				expect(skeleton).not.toHaveClass('motion-safe:animate-pulse')
			}
		})

		// In `'config'` mode the toolbar shows the button of the settings, whose fill reports the lens.
		it('shows the magnifier settings button with no fill when the load fails', async () => {
			ensureDocumentLoad('/missing.pdf', () => Promise.reject(new PdfFetchError(404)))

			const { container } = renderUI(
				<PdfViewer src="/missing.pdf" magnifier={{ mode: 'config' }} />,
			)

			await act(async () => {})

			expect(getSlot(container, 'pdf-viewer-magnifier-settings-trigger')).toHaveAttribute(
				'data-variant',
				'plain',
			)
		})

		it.each([
			[new PdfFetchError(403), "You don't have access to this file."],
			[new PdfFetchError(503), 'The server could not send the file.'],
			[
				Object.assign(new Error('Invalid PDF structure.'), { name: 'InvalidPDFException' }),
				"This file isn't a valid PDF.",
			],
			[
				Object.assign(new Error('No password given'), { name: 'PasswordException' }),
				'This PDF is protected by a password.',
			],
			[new Error('network down'), 'Something went wrong while opening the file.'],
		])('says why the load failed: %s', async (error, detail) => {
			ensureDocumentLoad('/broken.pdf', () => Promise.reject(error))

			renderUI(<PdfViewer src="/broken.pdf" />)

			await act(async () => {})

			expect(screen.getByRole('alert')).toHaveTextContent(detail)
		})

		// A request from the page can fail where a visit to the address works, such as a server
		// with no CORS headers.
		it('offers to open the file where the request got no response', async () => {
			ensureDocumentLoad('/cross.pdf', () => Promise.reject(new PdfFetchError(null)))

			renderUI(<PdfViewer src="/cross.pdf" />)

			await act(async () => {})

			expect(screen.getByRole('alert')).toHaveTextContent("The file couldn't be reached.")

			const link = screen.getByRole('link', { name: 'Open file' })

			expect(link).toHaveAttribute('href', '/cross.pdf')

			expect(link).toHaveAttribute('target', '_blank')
		})

		it('loads again on Try again, and keeps the failure and its button while the retry runs', async () => {
			const onError = vi.fn()

			// The retry fetches the document. Stubbed before the first `await`, so a case past its
			// time limit cannot write the global under a later case.
			const fetched = deferred<Response>()

			const fetch = vi.fn(() => fetched.promise)

			vi.stubGlobal('fetch', fetch)

			ensureDocumentLoad('/flaky.pdf', () => Promise.reject(new PdfFetchError(503)))

			renderUI(<PdfViewer src="/flaky.pdf" onError={onError} />)

			await act(async () => {})

			expect(onError).toHaveBeenCalledTimes(1)

			const button = screen.getByRole('button', { name: 'Try again' })

			await act(async () => mouseClick(button))

			expect(fetch).toHaveBeenCalledWith('/flaky.pdf')

			// The same button, busy, so the focus that it has stays.
			expect(screen.getByRole('button', { name: /Try again/ })).toBe(button)

			expect(button).toHaveAttribute('aria-busy', 'true')

			const alert = screen.getByRole('alert')

			expect(alert).toHaveTextContent('The server could not send the file.')

			await act(async () => {
				fetched.reject(new TypeError('Failed to fetch'))

				await fetched.promise.catch(noop)
			})

			await waitFor(() => expect(onError).toHaveBeenCalledTimes(2))

			// A new alert, so a screen reader speaks the second failure too, also with the same text.
			expect(screen.getByRole('alert')).not.toBe(alert)

			expect(screen.getByRole('alert')).toHaveTextContent("The file couldn't be reached.")

			expect(screen.getByRole('link', { name: 'Open file' })).toHaveAttribute('href', '/flaky.pdf')

			expect(screen.getByRole('button', { name: 'Try again' })).not.toHaveAttribute('aria-busy')
		})

		/*
		 * The Try again button has the focus when a new load opens the document. The failure state
		 * then goes, with the button, and the focus must not drop to the body (WCAG 2.4.3). The
		 * load goes through the loader seam of the cache, as a retry that opens the document does.
		 */
		it('gives the focus to the page picker when a load opens the document under the failure', async () => {
			ensureDocumentLoad('/flaky.pdf', () => Promise.reject(new PdfFetchError(503)))

			renderUI(<PdfViewer src="/flaky.pdf" />)

			await act(async () => {})

			screen.getByRole('button', { name: 'Try again' }).focus()

			await act(async () => {
				ensureDocumentLoad('/flaky.pdf', (report) => {
					report.open(
						[1, 2, 3].map((id) => ({ id, src: '', label: `Page ${id}`, width: 918, height: 1188 })),
					)

					return Promise.resolve()
				})
			})

			expect(screen.queryByRole('alert')).toBeNull()

			await waitFor(() =>
				expect(screen.getByRole('combobox', { name: 'Current page' })).toHaveFocus(),
			)
		})

		// While the document opens, the picker is disabled. The loss then goes to the surface that
		// holds the viewer, here the Dialog, which keeps the focus in itself.
		it('gives the focus to the surface around the viewer while the picker is disabled', async () => {
			ensureDocumentLoad('/flaky.pdf', () => Promise.reject(new PdfFetchError(503)))

			renderUI(
				<Dialog open onOpenChange={noop}>
					<DialogPanel aria-label="Document">
						<DialogBody>
							<PdfViewer src="/flaky.pdf" />
						</DialogBody>
					</DialogPanel>
				</Dialog>,
			)

			await act(async () => {})

			screen.getByRole('button', { name: 'Try again' }).focus()

			// A load that has not opened the document yet: the picker stays disabled.
			await act(async () => {
				ensureDocumentLoad('/flaky.pdf', () => new Promise<void>(() => {}))
			})

			expect(screen.queryByRole('alert')).toBeNull()

			await waitFor(() => expect(screen.getByRole('dialog', { name: 'Document' })).toHaveFocus())
		})

		it('shows no toolbar when the document opens with no page', async () => {
			ensureDocumentLoad('/blank.pdf', (report) => {
				report.open([])

				return Promise.resolve()
			})

			const { container } = renderUI(<PdfViewer src="/blank.pdf" />)

			await act(async () => {})

			expect(bySlot(container, 'pdf-viewer-pane')).toHaveTextContent('No pages to display')

			expect(screen.queryByRole('toolbar', { name: 'PDF controls' })).toBeNull()
		})

		// While the document opens, the bar keeps its place, so the page does not shift when
		// the document lands. Its controls wait for the page count.
		it('shows the toolbar, with its controls disabled, while the document opens', () => {
			ensureDocumentLoad('/slow.pdf', () => new Promise<void>(() => {}))

			renderUI(<PdfViewer src="/slow.pdf" />)

			expect(screen.getByRole('toolbar', { name: 'PDF controls' })).toBeInTheDocument()

			expect(screen.getByLabelText('Rotate')).toHaveAttribute('aria-disabled', 'true')
		})

		it('shows the first page and every control while later pages still render', async () => {
			const finish = openPartial('/partial.pdf')

			const { container } = renderUI(<PdfViewer src="/partial.pdf" />)

			expect(bySlot(container, 'pdf-viewer-viewport')?.querySelector('img')).toHaveAttribute(
				'src',
				'page-1.png',
			)

			expect(bySlot(container, 'pdf-viewer-page-total')).toHaveTextContent('3')

			expect(screen.getByLabelText('Rotate')).toBeEnabled()

			expect(bySlot(container, 'listbox-button')).toBeEnabled()

			await finish()
		})

		it('reports the load when the document opens, with its full page count', async () => {
			const finish = openPartial('/partial.pdf')

			const onLoad = vi.fn()

			renderUI(<PdfViewer src="/partial.pdf" onLoad={onLoad} />)

			expect(onLoad).toHaveBeenCalledExactlyOnceWith(3)

			await finish()

			expect(onLoad).toHaveBeenCalledOnce()
		})

		// The page count is whole at the open, so a later page is not clamped to the pages
		// rendered so far. It shows its placeholder, and then its image.
		it('opens on a later page that has not rendered yet, without a jump', async () => {
			const finish = openPartial('/partial.pdf')

			const { container } = renderUI(<PdfViewer src="/partial.pdf" defaultPage={3} />)

			expect(bySlot(container, 'listbox-button')).toHaveTextContent('3')

			expect(screen.getByLabelText('Loading PDF')).toBeInTheDocument()

			expect(bySlot(container, 'pdf-viewer-viewport')?.querySelector('img')).toBeNull()

			await finish()
		})

		// The queue renders the page that the viewer shows. The viewer asks for it before the
		// document opens, so the first render is the page the reader sees.
		it('asks the queue for the page that it shows, first and after a change', async () => {
			// A render that never ends, and rejects on a cancel as a pdf.js render does.
			const render = vi.fn(() => {
				let cancel = () => {}

				const promise = new Promise<string | null>((_, reject) => {
					cancel = () => reject(new Error('canceled'))
				})

				return { promise, cancel }
			})

			ensureDocumentLoad('/queue.pdf', (report) => {
				report.open(
					[1, 2, 3, 4, 5, 6].map((id) => ({
						id,
						src: '',
						label: `Page ${id}`,
						width: 918,
						height: 1188,
					})),
				)

				report.serve(render)

				return Promise.resolve()
			})

			const { rerender } = renderUI(<PdfViewer src="/queue.pdf" page={4} />)

			expect(render).toHaveBeenNthCalledWith(1, 3, 'full', 1)

			rerender(<PdfViewer src="/queue.pdf" page={6} />)

			await act(async () => {})

			expect(render).toHaveBeenLastCalledWith(5, 'full', 1)
		})

		// The `src` path keeps a full raster as a bitmap, with no encode. The viewport draws it on
		// a canvas that carries the name of the page.
		it('shows a page that rendered to a bitmap on a named canvas', async () => {
			const bitmap = { width: 918, height: 1188, close: vi.fn() } as unknown as ImageBitmap

			ensureDocumentLoad('/bitmap.pdf', (report) => {
				report.open([{ id: 1, src: '', label: 'Page 1', width: 918, height: 1188 }])

				report.serve(() => ({ promise: Promise.resolve(bitmap), cancel: () => {} }))

				return Promise.resolve()
			})

			const { container } = renderUI(<PdfViewer src="/bitmap.pdf" />)

			// Lets the render land.
			await act(async () => {})

			const viewport = bySlot(container, 'pdf-viewer-viewport')

			expect(viewport?.querySelector('canvas')).toHaveAttribute('aria-label', 'Page 1')

			expect(viewport?.querySelector('img')).toBeNull()
		})

		// A page that shows wider than its slot renders again at a larger scale. The frame here
		// shows the page at twice its slot size, as a zoom of 2 does.
		it('asks the queue for a sharp raster of a zoomed page', async () => {
			const observers = stubResizeObserver()

			const render = vi.fn((_index: number, _raster: string, factor = 1) => ({
				promise: Promise.resolve({
					width: 918 * factor,
					height: 1188 * factor,
					close: vi.fn(),
				} as unknown as ImageBitmap),
				cancel: () => {},
			}))

			ensureDocumentLoad('/zoom.pdf', (report) => {
				report.open([{ id: 1, src: '', label: 'Page 1', width: 918, height: 1188 }])

				report.serve(render)

				return Promise.resolve()
			})

			const { container } = renderUI(<PdfViewer src="/zoom.pdf" defaultZoom={2} />)

			const frame = await waitFor(() =>
				present(container.querySelector('div[data-slot="pdf-viewer-page-frame"]'), 'page frame'),
			)

			// The scroll region observes the frame too, among the children of the viewport.
			const observer = observers.find(
				(held) => held.targets.length === 1 && held.targets[0] === frame,
			)

			if (!observer) throw new Error('expected an observer of the page frame')

			act(() => {
				observer.callback(
					[{ target: frame, contentRect: { width: 918 * 2, height: 1188 * 2 } } as never],
					observer as never,
				)
			})

			// The rail asks for the thumbnail too, so only the full rasters count here.
			await waitFor(() =>
				expect(
					render.mock.calls.filter((call) => call[1] === 'full').map((call) => call[2]),
				).toEqual([1, 2]),
			)
		})

		// The frame is there while the document loads, so the cache has the width before the first
		// raster lands. The sharp raster of the page then comes before its neighbor.
		it('renders the sharp raster of the shown page before its neighbor', async () => {
			const observers = stubResizeObserver()

			const render = vi.fn((_index: number, _raster: string, factor = 1) => ({
				promise: Promise.resolve({
					width: 918 * factor,
					height: 1188 * factor,
					close: vi.fn(),
				} as unknown as ImageBitmap),
				cancel: () => {},
			}))

			const opened = deferred()

			ensureDocumentLoad('/order.pdf', async (report) => {
				await opened.promise

				report.open(
					[1, 2].map((id) => ({ id, src: '', label: `Page ${id}`, width: 918, height: 1188 })),
				)

				report.serve(render)
			})

			const { container } = renderUI(<PdfViewer src="/order.pdf" defaultZoom={2} />)

			const frame = present(
				container.querySelector('div[data-slot="pdf-viewer-page-frame"]'),
				'page frame',
			)

			expect(screen.getByLabelText('Loading PDF')).toBeInTheDocument()

			const observer = observers.find(
				(held) => held.targets.length === 1 && held.targets[0] === frame,
			)

			if (!observer) throw new Error('expected an observer of the page frame')

			act(() => {
				observer.callback(
					[{ target: frame, contentRect: { width: 918 * 2, height: 1188 * 2 } } as never],
					observer as never,
				)
			})

			// The load lands in steps, and so do the renders that it starts. The wait below
			// holds each of them, so none lands outside it.
			opened.resolve()

			await waitFor(() =>
				expect(
					render.mock.calls
						.filter((call) => call[1] === 'full')
						.map(([index, , factor = 1]) => [index, factor]),
				).toEqual([
					[0, 1],
					[0, 2],
					[1, 1],
				]),
			)

			// The rail asks for its thumbnails after the observer reports its tiles. The case
			// ends when the queue has nothing left to render.
			await waitFor(() =>
				expect(documentCacheState().find((held) => held.src === '/order.pdf')?.rendering).toBe(
					false,
				),
			)
		})

		// The rail names the tiles it shows, and the queue renders their thumbnails. The jsdom
		// observer reports every tile in view.
		it('asks the queue for the thumbnails that the rail shows', async () => {
			const render = vi.fn((index: number, raster: string) => ({
				promise: Promise.resolve(`blob:${raster}-${index}`),
				cancel: () => {},
			}))

			ensureDocumentLoad('/rail.pdf', (report) => {
				report.open(
					[1, 2, 3].map((id) => ({ id, src: '', label: `Page ${id}`, width: 918, height: 1188 })),
				)

				report.serve(render)

				return Promise.resolve()
			})

			const { container } = renderUI(<PdfViewer src="/rail.pdf" />)

			await waitFor(() =>
				expect(
					allBySlot(container, 'pdf-viewer-thumbnail')[2]?.querySelector('img'),
				).toHaveAttribute('src', 'blob:thumbnail-2'),
			)

			expect(render).toHaveBeenCalledWith(2, 'thumbnail', 1)
		})
	})

	it('toggles the desktop thumbnail sidebar from the toolbar', async () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		const sidebar = bySlot(container, 'pdf-viewer-sidebar')

		expect(sidebar).not.toHaveAttribute('inert')

		const toggle = screen.getByLabelText('Hide thumbnails')

		expect(toggle).toBeExpanded()

		const user = setupUser()

		await user.click(toggle)

		const collapsedToggle = screen.getByLabelText('Show thumbnails')

		expect(collapsedToggle).toBeCollapsed()

		expect(bySlot(container, 'pdf-viewer-sidebar')).toHaveAttribute('inert')
	})

	/*
	 * The rail does not follow the page count, so a one-page document has it too. A rail that
	 * followed the count changed the layout when the count arrived with the document.
	 *
	 * Asserted through the toolbar's own toggle rather than the `inert` attribute, because that
	 * is the state a reader can see and act on.
	 */
	it('opens with the thumbnail sidebar open on a single-page document', () => {
		renderUI(<PdfViewer pages={pages.slice(0, 1)} />)

		expect(screen.getByLabelText('Hide thumbnails')).toBeExpanded()
	})

	// The press of the reader holds, and a new document does not open the rail again.
	it('keeps the sidebar the reader closed when the pages change', async () => {
		const { rerender } = renderUI(<PdfViewer pages={pages.slice(0, 1)} />)

		await setupUser().click(screen.getByLabelText('Hide thumbnails'))

		rerender(<PdfViewer pages={pages} />)

		expect(screen.getByLabelText('Show thumbnails')).toBeCollapsed()
	})

	/*
	 * The rail is furniture, not an arrival: it is there from the first paint, and stands still.
	 * The reader's press is a change they made, and that one travels.
	 */
	it('takes no slide until the reader presses the toggle', async () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		const rail = getSlot(container, 'pdf-viewer-sidebar')

		expect(rail.className).not.toContain('transition-[margin]')

		await setupUser().click(screen.getByLabelText('Hide thumbnails'))

		expect(rail.className).toContain('transition-[margin]')
	})

	/*
	 * A dialog opener, not a disclosure toggle. The name states the one action the button has,
	 * and `aria-expanded` reports the state of the dialog it opens.
	 */
	it('opens the mobile thumbnails sheet from a dialog opener', async () => {
		stubMatchMedia(() => false)

		renderUI(<PdfViewer pages={pages} />)

		const opener = screen.getByLabelText('Show thumbnails')

		expect(opener).toHaveAttribute('aria-haspopup', 'dialog')

		expect(opener).toBeCollapsed()

		const user = setupUser()

		await user.click(opener)

		expect(screen.getByLabelText('Show thumbnails')).toHaveAttribute('aria-haspopup', 'dialog')

		expect(screen.getByLabelText('Show thumbnails')).toBeExpanded()
	})

	it('opens the thumbnails in a sheet at a wide viewport when `thumbnails` is a sheet', () => {
		const { container } = renderUI(<PdfViewer pages={pages} thumbnails="sheet" />)

		expect(bySlot(container, 'pdf-viewer-sidebar')).toBeNull()

		expect(screen.getByLabelText('Show thumbnails')).toHaveAttribute('aria-haspopup', 'dialog')
	})

	it('keeps the close button out of the heading of the mobile thumbnails sheet', async () => {
		stubMatchMedia(() => false)

		renderUI(<PdfViewer pages={pages} />)

		await setupUser().click(screen.getByLabelText('Show thumbnails'))

		const heading = screen.getByRole('heading', { name: 'Pages' })

		// A heading takes phrasing content only, and its text names the dialog.
		expect(heading.querySelector('button, div')).toBeNull()

		expect(screen.getByRole('dialog', { name: 'Pages' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
	})

	// A tablet rotation across lg with the sheet open. The desktop layout unmounts the sheet
	// panel. When the viewport narrows again, the modal must not open without a press.
	it('does not reopen the mobile thumbnails sheet after a trip to desktop', async () => {
		let wide = false

		const listeners = new Set<() => void>()

		// A live `matches`, since the media-query registry holds one list for each query.
		vi.stubGlobal('matchMedia', (query: string) => ({
			media: query,
			onchange: null,
			get matches() {
				return wide && query === `(min-width: ${BREAKPOINT_WIDTHS.lg})`
			},
			addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
			removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
			addListener: noop,
			removeListener: noop,
			dispatchEvent: () => false,
		}))

		const resize = (next: boolean) => {
			wide = next

			act(() => {
				for (const listener of listeners) listener()
			})
		}

		renderUI(<PdfViewer pages={pages} />)

		await setupUser().click(screen.getByLabelText('Show thumbnails'))

		expect(screen.getByRole('dialog', { name: 'Pages' })).toBeInTheDocument()

		resize(true)

		expect(screen.queryByRole('dialog', { name: 'Pages' })).toBeNull()

		// The button that opened the sheet is gone on desktop, so the sheet gives
		// the focus to the nearest control of the viewer at its unmount: the
		// toggle of the rail. The tooltip of the toggle then opens.
		await act(async () => {})

		expect(screen.getByLabelText('Hide thumbnails')).toHaveFocus()

		resize(false)

		expect(screen.queryByRole('dialog', { name: 'Pages' })).toBeNull()

		expect(screen.getByLabelText('Show thumbnails')).toBeCollapsed()
	})

	it('exposes the aria-label on the root', () => {
		const { container } = renderUI(<PdfViewer pages={pages} aria-label="Invoice viewer" />)

		expect(bySlot(container, 'pdf-viewer')).toHaveAttribute('aria-label', 'Invoice viewer')
	})

	it("does not size the next page using the previous page's natural dimensions", () => {
		const { container, rerender } = renderUI(<PdfViewer pages={pages} page={1} />)

		const viewport = getSlot(container, 'pdf-viewer-pane')

		const img = present<HTMLImageElement>(viewport.querySelector('img'), 'img')

		Object.defineProperty(img, 'naturalWidth', { value: 800, configurable: true })

		Object.defineProperty(img, 'naturalHeight', { value: 600, configurable: true })

		act(() => {
			fireEvent.load(img)
		})

		expect(viewport.style.aspectRatio).toBe('800 / 600')

		rerender(<PdfViewer pages={pages} page={2} />)

		// Without the per-page reset, the viewport would keep the previous page's
		// 800/600 ratio until the new image fires its own load event.
		expect(viewport.style.aspectRatio).toBe('612 / 792')
	})

	// The `<img>` keeps its `src`, so it fires no new `load` event.
	it('keeps the page on screen when a new set of pages keeps its image', () => {
		const { container, rerender } = renderUI(<PdfViewer pages={pages.slice(0, 1)} />)

		const viewport = getSlot(container, 'pdf-viewer-pane')

		const img = present<HTMLImageElement>(viewport.querySelector('img'), 'img')

		Object.defineProperty(img, 'naturalWidth', { value: 800, configurable: true })

		Object.defineProperty(img, 'naturalHeight', { value: 600, configurable: true })

		fireEvent.load(img)

		rerender(<PdfViewer pages={pages} />)

		expect(viewport.querySelector('img')).toBe(img)

		expect(img.style.visibility).not.toBe('hidden')

		expect(viewport.style.aspectRatio).toBe('800 / 600')
	})

	it('keeps the rotation when the parent renders the same pages as a new array', async () => {
		const inline = () => pages.map((entry) => ({ ...entry }))

		const { container, rerender } = renderUI(<PdfViewer pages={inline()} />)

		const img = present<HTMLImageElement>(
			getSlot(container, 'pdf-viewer-viewport').querySelector('img'),
			'img',
		)

		await setupUser().click(screen.getByLabelText('Rotate'))

		expect(img.style.transform).toContain('rotate(90deg)')

		rerender(<PdfViewer pages={inline()} />)

		expect(img.style.transform).toContain('rotate(90deg)')
	})

	it('resets the rotation when the pages change to a different document', async () => {
		const { container, rerender } = renderUI(<PdfViewer pages={pages} />)

		await setupUser().click(screen.getByLabelText('Rotate'))

		rerender(<PdfViewer pages={[{ id: 'a', src: 'other-1.png' }]} />)

		const img = present<HTMLImageElement>(
			getSlot(container, 'pdf-viewer-viewport').querySelector('img'),
			'img',
		)

		expect(img.style.transform).toContain('rotate(0deg)')
	})

	it("does not size a new document's page with the previous document's natural dimensions", () => {
		const { container, rerender } = renderUI(<PdfViewer pages={[{ src: 'first.png' }]} />)

		const viewport = getSlot(container, 'pdf-viewer-pane')

		const img = present<HTMLImageElement>(viewport.querySelector('img'), 'img')

		Object.defineProperty(img, 'naturalWidth', { value: 800, configurable: true })

		Object.defineProperty(img, 'naturalHeight', { value: 600, configurable: true })

		act(() => {
			fireEvent.load(img)
		})

		expect(viewport.style.aspectRatio).toBe('800 / 600')

		// The pages carry no `id`, so only the document identity tells the two apart.
		rerender(<PdfViewer pages={[{ src: 'second.png' }]} />)

		expect(viewport.style.aspectRatio).toBe('612 / 792')
	})
})

describe('PdfViewerThumbnailList', () => {
	const renderList = (loading: boolean, count: number) =>
		renderUI(
			<PdfViewerThumbnailList
				items={pages.slice(0, count).map((page, index) => ({
					key: index,
					pageNumber: index + 1,
					label: page.label ?? `Page ${index + 1}`,
					thumbnail: page.src,
				}))}
				loading={loading}
				safePage={1}
				goToPage={noop}
				scrollCurrentIntoView={null}
				defaultRatio={612 / 792}
			/>,
		)

	it('hides the list of loading placeholders from assistive tech', () => {
		const { container } = renderList(true, 0)

		const list = getSlot(container, 'pdf-viewer-thumbnails')

		// Empty placeholder items would read as a list of blank entries.
		expect(list).toHaveAttribute('aria-hidden', 'true')

		expect(allBySlot(container, 'pdf-viewer-thumbnail-placeholder').length).toBeGreaterThan(0)
	})

	// After a load that failed, no pages are on the way. A list of one message would read as a page.
	it('says there are no pages, and renders no list, when no pages are on the way', () => {
		const { container } = renderList(false, 0)

		expect(getSlot(container, 'pdf-viewer-thumbnails-empty')).toHaveTextContent('No pages')

		expect(container.querySelector('ul')).toBeNull()
	})

	it('exposes the list once a thumbnail resolves', () => {
		const { container } = renderList(true, 2)

		expect(getSlot(container, 'pdf-viewer-thumbnails')).not.toHaveAttribute('aria-hidden')
	})
})

describe('downloadPdf', () => {
	it('creates an anchor with the src, clicks it, and removes it', () => {
		const createElement = vi.spyOn(document, 'createElement')

		const anchor = captureAppended(() => downloadPdf('/doc.pdf', 'doc.pdf'), 'a')

		expect(createElement).toHaveBeenCalledWith('a')

		expect(anchor.href).toContain('/doc.pdf')

		expect(anchor.download).toBe('doc.pdf')

		expect(anchor.rel).toBe('noopener')

		expect(anchor.target).toBe('_blank')

		expect(anchor.parentNode).toBeNull()
	})

	it('defaults the download attribute to an empty string when no filename is provided', () => {
		const anchor = captureAppended(() => downloadPdf('/doc.pdf'), 'a')

		expect(anchor.download).toBe('')
	})
})

describe('pdfNameFromSrc', () => {
	it('takes the last path segment, decoded, without the query', () => {
		expect(pdfNameFromSrc('/files/March%20invoice.pdf?v=3#page=2')).toBe('March invoice.pdf')
	})

	it('adds the pdf extension to a segment that has none', () => {
		expect(pdfNameFromSrc('https://example.com/documents/42')).toBe('42.pdf')
	})

	it('gives no name for a source with no legible name', () => {
		expect(pdfNameFromSrc('https://example.com/')).toBeUndefined()

		expect(pdfNameFromSrc('blob:https://example.com/0f6c1e2a')).toBeUndefined()

		expect(pdfNameFromSrc('data:application/pdf;base64,JVBERi0=')).toBeUndefined()
	})
})

describe('printPdf', () => {
	it('appends a hidden iframe pointing at the src', () => {
		const iframe = captureAppended(() => printPdf('/doc.pdf'), 'iframe')

		expect(iframe.src).toContain('/doc.pdf')

		expect(iframe.getAttribute('aria-hidden')).toBe('true')
	})

	it('opens the pdf in a new tab when the iframe fails to load', () => {
		const open = vi.spyOn(window, 'open').mockImplementation(() => null)

		const iframe = captureAppended(() => printPdf('/fail.pdf'), 'iframe')

		iframe.dispatchEvent(new Event('error'))

		expect(open).toHaveBeenCalledWith('/fail.pdf', '_blank', 'noopener,noreferrer')
	})

	// The frame lifecycle is `printInHiddenFrame`'s, driven by `print-frame.test.ts`.
	// What is the viewer's own is `src` above and the `onFail` arm here.
	it('falls back to a new tab and cleans up when printing through the iframe throws', () => {
		const open = vi.spyOn(window, 'open').mockImplementation(() => null)

		const iframe = captureAppended(() => printPdf('/doc.pdf'), 'iframe')

		const win = {
			addEventListener: vi.fn(),
			focus: vi.fn(),
			print: vi.fn(() => {
				throw new Error('print blocked')
			}),
		}

		Object.defineProperty(iframe, 'contentWindow', { value: win, configurable: true })

		iframe.dispatchEvent(new Event('load'))

		expect(open).toHaveBeenCalledWith('/doc.pdf', '_blank', 'noopener,noreferrer')

		expect(iframe.parentNode).toBeNull()
	})
})

describe('PdfViewerZoomControls', () => {
	const levels = [0.5, 1, 2]

	function renderControls(
		zoomValue: number,
		zoomLevels: number[],
		setValue: () => void,
		{
			fit = 'page',
			fitTo = vi.fn(),
			failed = false,
		}: { fit?: PdfViewerFit; fitTo?: () => void; failed?: boolean } = {},
	) {
		return renderUI(
			<Toolbar aria-label="PDF tools">
				<PdfViewerZoomControls
					zoom={{ value: zoomValue, levels: zoomLevels, setValue, fit, defaultFit: 'page', fitTo }}
					disabled={false}
					fitToWidth
					layout="buttons"
					failed={failed}
				/>
			</Toolbar>,
		)
	}

	it('steps to the next configured level on zoom in and out', () => {
		const setValue = vi.fn()

		renderControls(1, levels, setValue)

		fireEvent.click(screen.getByLabelText('Zoom in'))

		expect(setValue).toHaveBeenLastCalledWith(2)

		fireEvent.click(screen.getByLabelText('Zoom out'))

		expect(setValue).toHaveBeenLastCalledWith(0.5)
	})

	it('resets to a zoom of 1 under the fit of the viewer on reset zoom', () => {
		const fitTo = vi.fn()

		renderControls(2, levels, vi.fn(), { fitTo })

		fireEvent.click(screen.getByLabelText('Reset zoom'))

		expect(fitTo).toHaveBeenLastCalledWith('page')
	})

	it('sets a zoom of 1 under a width fit on fit to width', () => {
		const fitTo = vi.fn()

		renderControls(1, levels, vi.fn(), { fitTo })

		fireEvent.click(screen.getByLabelText('Fit to width'))

		expect(fitTo).toHaveBeenLastCalledWith('width')
	})

	it('presses fit to width at a zoom of 1 under a width fit, and a press fits the page', () => {
		const fitTo = vi.fn()

		renderControls(1, levels, vi.fn(), { fit: 'width', fitTo })

		const toggle = screen.getByLabelText('Fit to width')

		expect(toggle).toBePressed()

		expect(toggle).not.toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByLabelText('Reset zoom')).not.toHaveAttribute('aria-disabled', 'true')

		fireEvent.click(toggle)

		expect(fitTo).toHaveBeenLastCalledWith('page')
	})

	it('leaves fit to width unpressed under a width fit at another zoom, and a press fits the width', () => {
		const fitTo = vi.fn()

		renderControls(2, levels, vi.fn(), { fit: 'width', fitTo })

		const toggle = screen.getByLabelText('Fit to width')

		expect(toggle).toBeUnpressed()

		fireEvent.click(toggle)

		expect(fitTo).toHaveBeenLastCalledWith('width')
	})

	it('leaves fit to width unpressed after a load that failed', () => {
		renderControls(1, levels, vi.fn(), { fit: 'width', failed: true })

		expect(screen.getByLabelText('Fit to width')).toBeUnpressed()
	})

	it('falls back to a zoom of 1 and disables every control when no levels are configured', () => {
		const setValue = vi.fn()

		renderControls(1, [], setValue)

		for (const label of ['Zoom in', 'Zoom out', 'Reset zoom']) {
			expect(screen.getByLabelText(label)).toHaveAttribute('aria-disabled', 'true')
		}

		fireEvent.click(screen.getByLabelText('Zoom in'))

		expect(setValue).not.toHaveBeenCalled()
	})
})

const sizedPages: PdfViewerPage[] = [
	// width/height are the rasterized image's pixels; pointWidth/pointHeight are the page's
	// own US Letter size. Both are needed here: the first makes the page measurable in jsdom
	// (no image load fires), the second is the divisor for an inch-specified region.
	{
		id: 'a',
		src: 'page-1.png',
		label: 'Page 1',
		width: 850,
		height: 1100,
		pointWidth: 612,
		pointHeight: 792,
	},
	{
		id: 'b',
		src: 'page-2.png',
		label: 'Page 2',
		width: 850,
		height: 1100,
		pointWidth: 612,
		pointHeight: 792,
	},
]

const highlights: PdfViewerHighlight[] = [
	{
		id: 'total',
		page: 1,
		rect: { x: 0.1, y: 0.2, width: 0.3, height: 0.05 },
		label: 'Total charges',
	},
	{ id: 'pro', page: 2, rect: { x: 0.5, y: 0.6, width: 0.2, height: 0.05 }, label: 'PRO number' },
]

/** The {@link highlights}, with a third region on page 1, below the total. */
const withInvoice: PdfViewerHighlight[] = [
	...highlights,
	{
		id: 'invoice',
		page: 1,
		rect: { x: 0.1, y: 0.4, width: 0.3, height: 0.05 },
		label: 'Invoice number',
	},
]

/** Renders the sized pages with pressable regions. A case changes only the props that it tests. */
function renderHighlights(props: Partial<PdfViewerProps> = {}) {
	return renderUI(
		<PdfViewer
			pages={sizedPages}
			highlights={highlights}
			onActiveHighlightIdChange={noop}
			{...props}
		/>,
	)
}

describe('PdfViewer highlights', () => {
	it('renders no layer when there are no highlights', () => {
		const { container } = renderUI(<PdfViewer pages={sizedPages} />)

		expect(bySlot(container, 'pdf-viewer-highlights')).not.toBeInTheDocument()
	})

	it('renders only the active page’s regions', () => {
		renderHighlights()

		expect(screen.getByLabelText('Total charges')).toBeInTheDocument()

		expect(screen.queryByLabelText('PRO number')).not.toBeInTheDocument()
	})

	it('swaps the regions when the page changes', () => {
		const { rerender } = renderHighlights({ page: 1 })

		expect(screen.getByLabelText('Total charges')).toBeInTheDocument()

		rerender(
			<PdfViewer
				pages={sizedPages}
				page={2}
				highlights={highlights}
				onActiveHighlightIdChange={noop}
			/>,
		)

		expect(screen.getByLabelText('PRO number')).toBeInTheDocument()

		expect(screen.queryByLabelText('Total charges')).not.toBeInTheDocument()
	})

	it.for([
		{ name: 'positions a region in percentages of the layer', props: {} },
		{
			name: 'places an inch-specified region exactly where the equivalent fraction lands',
			// 0.85 in of 8.5 in wide, 2.2 in of 11 in tall: the 10% / 20% of the fraction case.
			props: {
				highlightUnit: 'inch',
				highlights: [
					{
						id: 'total',
						page: 1,
						rect: { x: 0.85, y: 2.2, width: 2.55, height: 0.55 },
						label: 'Total charges',
					},
				],
			},
		},
	] satisfies { name: string; props: Partial<PdfViewerProps> }[])('$name', ({ props }) => {
		renderHighlights(props)

		const region = screen.getByLabelText('Total charges')

		expect(region.style.left).toBe('10%')

		expect(region.style.top).toBe('20%')

		expect(region.style.width).toBe('30%')

		expect(region.style.height).toBe('5%')
	})

	it('renders no inch-specified region on a page that carries no extent', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderUI(
			<PdfViewer
				pages={[{ id: 'a', src: 'page-1.png', label: 'Page 1', width: 850, height: 1100 }]}
				highlightUnit="inch"
				highlights={[highlights[0] as PdfViewerHighlight]}
				onActiveHighlightIdChange={noop}
			/>,
		)

		expect(screen.queryByLabelText('Total charges')).not.toBeInTheDocument()

		expect(warn).toHaveBeenCalledWith(expect.stringContaining("needs the page's own size"))
	})

	it('reports the pressed region and marks it aria-current', () => {
		const onActiveHighlightIdChange = vi.fn()

		renderHighlights({ onActiveHighlightIdChange })

		const region = screen.getByLabelText('Total charges')

		expect(region).not.toHaveAttribute('aria-current')

		fireEvent.click(region)

		expect(onActiveHighlightIdChange).toHaveBeenCalledWith('total')

		expect(screen.getByLabelText('Total charges')).toHaveAttribute('aria-current', 'true')
	})

	/*
	 * The reader looks at the selected box, so that box is where they press to clear it. The
	 * press is still a press on that region, so `onHighlightClick` receives both presses.
	 */
	it('clears the selection when the active region is pressed again', () => {
		const onActiveHighlightIdChange = vi.fn()

		const onHighlightClick = vi.fn()

		renderHighlights({ onActiveHighlightIdChange, onHighlightClick })

		fireEvent.click(screen.getByLabelText('Total charges'))

		fireEvent.click(screen.getByLabelText('Total charges'))

		expect(onActiveHighlightIdChange.mock.calls).toEqual([['total'], [null]])

		expect(onHighlightClick.mock.calls).toEqual([['total'], ['total']])

		expect(screen.getByLabelText('Total charges')).not.toHaveAttribute('aria-current')
	})

	it('navigates to the page of a region the consumer activates', () => {
		const onPageChange = vi.fn()

		renderUI(
			<PdfViewer
				pages={sizedPages}
				highlights={highlights}
				activeHighlightId="pro"
				onPageChange={onPageChange}
			/>,
		)

		expect(onPageChange).toHaveBeenCalledWith(2)
	})

	it('does not navigate again when the same activeHighlightId re-renders', () => {
		const onPageChange = vi.fn()

		const { rerender } = renderUI(
			<PdfViewer
				pages={sizedPages}
				highlights={highlights}
				activeHighlightId="pro"
				onPageChange={onPageChange}
			/>,
		)

		rerender(
			<PdfViewer
				pages={sizedPages}
				highlights={highlights}
				activeHighlightId="pro"
				onPageChange={onPageChange}
			/>,
		)

		expect(onPageChange).toHaveBeenCalledTimes(1)
	})

	it('renders without throwing when activeHighlightId matches no region', () => {
		renderHighlights({ activeHighlightId: 'gone' })

		expect(screen.getByLabelText('Total charges')).not.toHaveAttribute('aria-current')
	})

	it('is decoration with no accessible regions when nothing listens for activation', () => {
		const { container } = renderUI(<PdfViewer pages={sizedPages} highlights={highlights} />)

		const layer = bySlot(container, 'pdf-viewer-highlights')

		expect(layer).toHaveAttribute('aria-hidden', 'true')

		expect(layer?.querySelector('button')).toBeNull()

		expect(screen.queryByLabelText('Total charges')).not.toBeInTheDocument()
	})

	/**
	 * The name of the selected region, drawn above it.
	 *
	 * The ring and the deeper wash say which of twenty boxes is selected; they cannot say
	 * which field selected it, and the reviewer who hovered a label across the split is
	 * asking exactly that.
	 *
	 * Queried off `document` and by its own slot, not by the tooltip chrome around it: the
	 * label portals out of the render container, and the toolbar's buttons wear that same
	 * chrome; a bare `[data-slot="tooltip-content"]` catches whichever toolbar tooltip the
	 * click that set up the case left open.
	 */
	function highlightLabel() {
		return bySlot(document.body, 'pdf-viewer-highlight-label')
	}

	it('names the selected region above it', () => {
		renderHighlights()

		// Nothing selected: no name to draw, and no panel floating over the page.
		expect(highlightLabel()).not.toBeInTheDocument()

		mouseClick(screen.getByLabelText('Total charges'))

		expect(highlightLabel()).toHaveTextContent('Total charges')
	})

	/*
	 * The label follows the selection rather than accumulating: one region is selected at a
	 * time, so there is only ever one name on the page.
	 */
	it('moves the name to the region selected next', () => {
		renderHighlights({ highlights: withInvoice })

		mouseClick(screen.getByLabelText('Total charges'))

		expect(highlightLabel()).toHaveTextContent('Total charges')

		mouseClick(screen.getByLabelText('Invoice number'))

		expect(highlightLabel()).toHaveTextContent('Invoice number')

		expect(allBySlot(document.body, 'pdf-viewer-highlight-label')).toHaveLength(1)
	})

	/*
	 * A box cannot say what it is, and a reader looking for one of twenty should not have to
	 * press each in turn to find out: every press changes the selection, and whatever the
	 * consumer hangs off it.
	 */
	it('names the region under the pointer, without selecting it', () => {
		const onActiveHighlightIdChange = vi.fn()

		renderHighlights({ onActiveHighlightIdChange })

		fireEvent.pointerOver(screen.getByLabelText('Total charges'))

		expect(highlightLabel()).toHaveTextContent('Total charges')

		// Named, not chosen: nothing about the selection moved.
		expect(onActiveHighlightIdChange).not.toHaveBeenCalled()
	})

	/*
	 * A tap sends `mouseover` after it ends, and nothing takes the name down until the next
	 * tap lands elsewhere. A touch screen shows no hover name, as it shows no hover tooltip.
	 */
	it('names no region for a touch', () => {
		renderHighlights()

		fireEvent.pointerOver(screen.getByLabelText('Total charges'), { pointerType: 'touch' })

		fireEvent.mouseOver(screen.getByLabelText('Total charges'))

		expect(highlightLabels()).toEqual([])
	})

	/** Every name on the page right now, in the order they were drawn. */
	function highlightLabels() {
		return allBySlot(document.body, 'pdf-viewer-highlight-label').map((el) => el.textContent)
	}

	/*
	 * A preview sits beside the selection rather than taking its place. They are different
	 * things to a reader (one is where they are working, the other is what they are checking)
	 * and the selection has a form field and a scroll position standing behind it.
	 */
	it('keeps the selected region named while the pointer names another', () => {
		const { container } = renderHighlights({ highlights: withInvoice })

		mouseClick(screen.getByLabelText('Total charges'))

		fireEvent.pointerOver(screen.getByLabelText('Invoice number'))

		expect(highlightLabels()).toEqual(['Total charges', 'Invoice number'])

		fireEvent.pointerLeave(getSlot(container, 'pdf-viewer-highlights'))

		// The preview withdraws; the one the reader came here for does not.
		expect(highlightLabels()).toEqual(['Total charges'])
	})

	/*
	 * The selected region already names itself, so hovering it says nothing new, and would say
	 * it twice, in two panels a few pixels apart.
	 */
	it('does not name the selected region twice when the pointer crosses it', () => {
		renderHighlights()

		mouseClick(screen.getByLabelText('Total charges'))

		fireEvent.pointerOver(screen.getByLabelText('Total charges'))

		expect(highlightLabels()).toEqual(['Total charges'])
	})

	/*
	 * The persisted name is a standing object over a layer of pressable boxes, and on a dense
	 * page it lands on its neighbors. Neither name may stand in the pointer's way: a reader who
	 * wants the box under one has to be able to point at the box.
	 *
	 * jsdom does no hit-testing, so this is read off the rule that governs it rather than by
	 * pointing at anything. The rule is `<FloatingSurface>`'s, deliberately: it drops the
	 * wrapper to `none` the moment a panel stops being real, so an exiting name cannot swallow
	 * presses meant for the page, which a subtree that had taken pointer events back on its own
	 * would go on doing for the whole length of the fade.
	 * `pdf-viewer-highlight-label.test.tsx` points at a real box through a real name.
	 *
	 * What is exercised beyond that is the shape that makes it work: the panel portals out of
	 * the layer on screen but stays a child of it in the tree, so a pointer that reaches it
	 * arrives at the layer's own handler as a pointer outside every region.
	 */
	it('leaves the boxes under both names open to the pointer', () => {
		renderHighlights({ highlights: withInvoice })

		mouseClick(screen.getByLabelText('Total charges'))

		fireEvent.pointerOver(screen.getByLabelText('Invoice number'))

		// Both names up, which is what makes the pair below a pair.
		expect(highlightLabels()).toEqual(['Total charges', 'Invoice number'])

		const [persisted, preview] = allBySlot(document.body, 'pdf-viewer-highlight-label') as [
			HTMLElement,
			HTMLElement,
		]

		const panel = (label: HTMLElement) =>
			label.closest<HTMLElement>('[data-slot="tooltip-content"]')

		expect(panel(persisted)?.style.pointerEvents).toBe('none')

		expect(panel(preview)?.style.pointerEvents).toBe('none')

		fireEvent.pointerOver(persisted)

		expect(highlightLabels()).toEqual(['Total charges'])
	})

	/*
	 * Hiding the overlay is a reader asking to see the page underneath. The selection survives
	 * it (the layer is hidden, not unmounted), but the name must not: it portals clear of the
	 * layer, so `hidden` does not reach it and it would float over a box that is not drawn.
	 */
	it('withdraws the name while the overlay is hidden, and brings it back', () => {
		renderHighlights()

		mouseClick(screen.getByLabelText('Total charges'))

		fireEvent.click(screen.getByLabelText('Highlights'))

		expect(highlightLabel()).not.toBeInTheDocument()

		fireEvent.click(screen.getByLabelText('Highlights'))

		expect(highlightLabel()).toHaveTextContent('Total charges')
	})

	/*
	 * The region already carries this string as its `aria-label`, and the layer announces it
	 * through a live region. A third copy with a role of its own would have a reader hear the
	 * same name twice for one selection.
	 */
	it('draws the name for the eye only, leaving the region to say it once', () => {
		renderHighlights()

		mouseClick(screen.getByLabelText('Total charges'))

		expect(highlightLabel()).toHaveAttribute('aria-hidden', 'true')

		// One accessible node with this name: the region itself.
		expect(screen.getAllByLabelText('Total charges')).toHaveLength(1)
	})

	/*
	 * A clear removes the wash and the name. The region keeps the focus and its name, so a reader
	 * hears no change. The announcement is the one place that says the selection went down.
	 */
	it('announces the selection and its clear', async () => {
		renderHighlights()

		const region = screen.getByLabelText('Total charges')

		fireEvent.click(region)

		await expectAnnouncement('Highlighted region: Total charges')

		fireEvent.keyDown(region, { key: 'Escape' })

		await expectAnnouncement('Highlighted region cleared')
	})

	// The page of the region shows its loading placeholder, and the layer mounts with the raster.
	it('announces a region on a page that has not rendered yet', async () => {
		ensureDocumentLoad('/cold-page.pdf', (report) => {
			report.open([1, 2].map((id) => ({ id, src: '', width: 918, height: 1188 })))

			report.page({ id: 1, src: 'page-1.png', width: 918, height: 1188 }, 0)

			return Promise.resolve()
		})

		await act(async () => {})

		const viewer = (activeHighlightId: string | null) => (
			<PdfViewer
				src="/cold-page.pdf"
				highlights={highlights}
				activeHighlightId={activeHighlightId}
				onActiveHighlightIdChange={noop}
			/>
		)

		const { container, rerender } = renderUI(viewer(null))

		rerender(viewer('pro'))

		expect(bySlot(container, 'pdf-viewer-page-image')).toBeNull()

		await expectAnnouncement('Highlighted region: PRO number')
	})

	// The open is not a change of the selection, as with `pages`. A region on a later page speaks
	// when the viewer turns to it.
	it('announces no region of the first page that was selected before the document opened', async () => {
		const opened = deferred()

		ensureDocumentLoad('/selected.pdf', async (report) => {
			await opened.promise

			report.open([{ id: 1, src: '', width: 918, height: 1188 }])
		})

		const { container } = renderUI(
			<PdfViewer
				src="/selected.pdf"
				highlights={highlights}
				activeHighlightId="total"
				onActiveHighlightIdChange={noop}
			/>,
		)

		await act(async () => opened.resolve())

		expect(bySlot(container, 'pdf-viewer-page-total')).toHaveTextContent('1')

		await flushAnnouncer()

		expect(liveRegion()?.textContent ?? '').not.toContain('Highlighted region')
	})

	/** A layer that becomes interactive has cleared nothing. */
	it('announces no clear when the regions become pressable', async () => {
		const { rerender } = renderUI(<PdfViewer pages={sizedPages} highlights={highlights} />)

		rerender(
			<PdfViewer pages={sizedPages} highlights={highlights} onActiveHighlightIdChange={noop} />,
		)

		await flushAnnouncer()

		expect(liveRegion()?.textContent ?? '').not.toContain('cleared')
	})

	/*
	 * A page turn takes the selected region off the screen, but the selection stays. The turn
	 * speaks through the viewport's own live region, and a clear here would say something false.
	 */
	it('announces no clear when a page turn hides the selected region', async () => {
		const { rerender } = renderHighlights({ page: 1 })

		fireEvent.click(screen.getByLabelText('Total charges'))

		await expectAnnouncement('Highlighted region: Total charges')

		rerender(
			<PdfViewer
				pages={sizedPages}
				page={2}
				highlights={highlights}
				onActiveHighlightIdChange={noop}
			/>,
		)

		await flushAnnouncer()

		expect(liveRegion()).not.toHaveTextContent('cleared')
	})

	it('offers the visibility toggle only when there are regions', () => {
		renderUI(<PdfViewer pages={sizedPages} />)

		expect(screen.queryByLabelText('Highlights')).not.toBeInTheDocument()
	})

	it('hides the layer without discarding the selection', () => {
		const { container } = renderHighlights()

		fireEvent.click(screen.getByLabelText('Total charges'))

		fireEvent.click(screen.getByLabelText('Highlights'))

		expect(bySlot(container, 'pdf-viewer-highlights')).toHaveAttribute('hidden')

		fireEvent.click(screen.getByLabelText('Highlights'))

		expect(bySlot(container, 'pdf-viewer-highlights')).not.toHaveAttribute('hidden')

		expect(screen.getByLabelText('Total charges')).toHaveAttribute('aria-current', 'true')
	})

	it('clears the selection on Escape without letting it reach an enclosing surface', () => {
		const onActiveHighlightIdChange = vi.fn()

		const onOuterKeyDown = vi.fn()

		renderUI(
			// Stands in for a drawer that would read Escape as a dismiss.
			<div role="dialog" aria-label="Drawer" onKeyDown={onOuterKeyDown}>
				<PdfViewer
					pages={sizedPages}
					highlights={highlights}
					onActiveHighlightIdChange={onActiveHighlightIdChange}
				/>
			</div>,
		)

		const region = screen.getByLabelText('Total charges')

		fireEvent.click(region)

		fireEvent.keyDown(region, { key: 'Escape' })

		expect(onActiveHighlightIdChange).toHaveBeenLastCalledWith(null)

		expect(onOuterKeyDown).not.toHaveBeenCalled()
	})

	/** With no selection to put down, Escape belongs to the surface that holds the viewer. */
	it('lets Escape reach an enclosing surface when no region is selected', () => {
		const onOuterKeyDown = vi.fn()

		renderUI(
			<div role="dialog" aria-label="Drawer" onKeyDown={onOuterKeyDown}>
				<PdfViewer pages={sizedPages} highlights={highlights} onActiveHighlightIdChange={noop} />
			</div>,
		)

		const region = screen.getByLabelText('Total charges')

		region.focus()

		const notCanceled = fireEvent.keyDown(region, { key: 'Escape' })

		expect(notCanceled).toBe(true)

		expect(onOuterKeyDown).toHaveBeenCalledTimes(1)
	})

	/*
	 * A press somewhere else puts the selection down.
	 *
	 * "Somewhere else" is the whole page surface (the page image and the matte a fitted page
	 * sits in) rather than the boxes alone, because that is where the reader's eye is when they
	 * decide they are done with the one they picked. Escape says the same thing from the
	 * keyboard; this is the pointer's way to say it, and until now there was none.
	 */
	it('clears the selection on the release of a press that lands on no region', () => {
		const onActiveHighlightIdChange = vi.fn()

		const { container } = renderHighlights({ onActiveHighlightIdChange })

		mouseClick(screen.getByLabelText('Total charges'))

		expect(onActiveHighlightIdChange).toHaveBeenLastCalledWith('total')

		const viewport = getSlot(container, 'pdf-viewer-viewport')

		// The press alone puts nothing down (WCAG 2.5.2). The release does.
		fireEvent.mouseDown(viewport)

		expect(onActiveHighlightIdChange).toHaveBeenLastCalledWith('total')

		fireEvent.mouseUp(viewport)

		fireEvent.click(viewport, { detail: 1 })

		expect(onActiveHighlightIdChange).toHaveBeenLastCalledWith(null)

		expect(screen.getByLabelText('Total charges')).not.toHaveAttribute('aria-current')
	})

	// The end of a drag that selects text on the page can send a click. A click on text that was
	// selected before the press is not such a drag, and text outside the viewer has no part in it.
	it.each([
		{ place: 'on the page during the press', during: true, outside: false, clears: false },
		{ place: 'on the page before the press', during: false, outside: false, clears: true },
		{ place: 'outside the viewer during the press', during: true, outside: true, clears: true },
	])('clears the region on a click with text selected $place: $clears', (press) => {
		const { container } = renderHighlights()

		mouseClick(screen.getByLabelText('Total charges'))

		const viewport = getSlot(container, 'pdf-viewer-viewport')

		const elsewhere = attach(
			Object.assign(document.createElement('p'), { textContent: 'Elsewhere' }),
		)

		onTestFinished(() => document.getSelection()?.removeAllRanges())

		const select = () =>
			document.getSelection()?.selectAllChildren(press.outside ? elsewhere : viewport)

		if (!press.during) select()

		fireEvent.mouseDown(viewport)

		if (press.during) select()

		fireEvent.mouseUp(viewport)

		fireEvent.click(viewport, { detail: 1 })

		expect(screen.getByLabelText('Total charges').hasAttribute('aria-current')).toBe(!press.clears)
	})

	/** A press on another region moves the selection to it, and does not clear the selection first. */
	it('does not clear the selection on a press that lands on another region', () => {
		const onActiveHighlightIdChange = vi.fn()

		renderHighlights({ highlights: withInvoice, onActiveHighlightIdChange })

		mouseClick(screen.getByLabelText('Total charges'))

		mouseClick(screen.getByLabelText('Invoice number'))

		expect(onActiveHighlightIdChange.mock.calls).toEqual([['total'], ['invoice']])
	})

	/*
	 * WCAG 2.5.2: a press acts on its release, as a native button does. A reader who presses
	 * the wrong box can move off it before they release the button, and nothing happens.
	 */
	it('selects a region on the release of the press, not on the press', () => {
		const onActiveHighlightIdChange = vi.fn()

		const onHighlightClick = vi.fn()

		renderHighlights({ onActiveHighlightIdChange, onHighlightClick })

		const region = screen.getByLabelText('Total charges')

		fireEvent.mouseDown(region)

		expect(onActiveHighlightIdChange).not.toHaveBeenCalled()

		expect(onHighlightClick).not.toHaveBeenCalled()

		expect(region).not.toHaveAttribute('aria-current')

		fireEvent.mouseUp(region)

		fireEvent.click(region, { detail: 1 })

		expect(onActiveHighlightIdChange).toHaveBeenCalledWith('total')

		expect(onHighlightClick).toHaveBeenCalledWith('total')
	})

	/*
	 * A press that starts on a region and ends on the page is a press that the reader took
	 * back. The browser sends its click to the nearest element that holds both ends, which is
	 * part of the page surface. That click must not put the selection down.
	 */
	it('keeps the selection through a press that leaves a region before its release', () => {
		const onActiveHighlightIdChange = vi.fn()

		const { container } = renderHighlights({ highlights: withInvoice, onActiveHighlightIdChange })

		mouseClick(screen.getByLabelText('Total charges'))

		onActiveHighlightIdChange.mockClear()

		const viewport = getSlot(container, 'pdf-viewer-viewport')

		fireEvent.mouseDown(screen.getByLabelText('Invoice number'))

		fireEvent.mouseUp(viewport)

		fireEvent.click(viewport, { detail: 1 })

		expect(onActiveHighlightIdChange).not.toHaveBeenCalled()

		expect(screen.getByLabelText('Total charges')).toHaveAttribute('aria-current', 'true')
	})

	/*
	 * The other way round: a press that starts on the page and ends on a region. The click goes
	 * to the layer, which is where the press started, so the press target alone does not show
	 * that the release was somewhere else.
	 */
	it('keeps the selection through a press that moves from the page onto a region', () => {
		const onActiveHighlightIdChange = vi.fn()

		const { container } = renderHighlights({ highlights: withInvoice, onActiveHighlightIdChange })

		mouseClick(screen.getByLabelText('Total charges'))

		onActiveHighlightIdChange.mockClear()

		const layer = getSlot(container, 'pdf-viewer-highlights')

		fireEvent.mouseDown(layer)

		fireEvent.mouseUp(screen.getByLabelText('Invoice number'))

		fireEvent.click(layer, { detail: 1 })

		expect(onActiveHighlightIdChange).not.toHaveBeenCalled()

		expect(screen.getByLabelText('Total charges')).toHaveAttribute('aria-current', 'true')
	})

	/** A Ctrl+primary press is the macOS secondary click: it opens the context menu, as a right press does. */
	it('neither selects nor clears on a Ctrl+primary press', () => {
		const onActiveHighlightIdChange = vi.fn()

		const { container } = renderHighlights({ onActiveHighlightIdChange })

		mouseClick(screen.getByLabelText('Total charges'), { button: 0, ctrlKey: true })

		expect(onActiveHighlightIdChange).not.toHaveBeenCalled()

		mouseClick(screen.getByLabelText('Total charges'))

		mouseClick(getSlot(container, 'pdf-viewer-viewport'), { button: 0, ctrlKey: true })

		expect(onActiveHighlightIdChange).not.toHaveBeenCalledWith(null)
	})

	/*
	 * Hiding the overlay is a reader asking to read the page under the boxes, and the selection
	 * is meant to survive that. A press on the page while they are reading it is a press on the
	 * page, not a dismissal of something that is not on screen.
	 */
	it('keeps the selection through a press while the overlay is hidden', () => {
		const onActiveHighlightIdChange = vi.fn()

		const { container } = renderHighlights({ onActiveHighlightIdChange })

		mouseClick(screen.getByLabelText('Total charges'))

		fireEvent.click(screen.getByLabelText('Highlights'))

		mouseClick(getSlot(container, 'pdf-viewer-viewport'))

		expect(onActiveHighlightIdChange).not.toHaveBeenCalledWith(null)
	})

	/*
	 * Decoration answers to the consumer alone. Without `onActiveHighlightIdChange` the boxes are
	 * not controls (the consumer drives what is marked from a list beside the viewer) so the
	 * page must not put down a selection it was handed.
	 */
	it('clears nothing on a press when the regions are decoration', () => {
		const { container } = renderUI(
			<PdfViewer pages={sizedPages} highlights={highlights} activeHighlightId="total" />,
		)

		// The name is what says a region is marked; a decorative layer has no `aria-current`.
		expect(highlightLabels()).toEqual(['Total charges'])

		mouseClick(getSlot(container, 'pdf-viewer-viewport'))

		expect(highlightLabels()).toEqual(['Total charges'])
	})

	it('keeps the whole layer to one tab stop', () => {
		renderUI(
			<PdfViewer
				pages={sizedPages}
				highlights={[
					highlights[0] as PdfViewerHighlight,
					{
						id: 'amount',
						page: 1,
						rect: { x: 0.1, y: 0.4, width: 0.2, height: 0.05 },
						label: 'Amount',
					},
				]}
				onActiveHighlightIdChange={noop}
			/>,
		)

		const stops = [screen.getByLabelText('Total charges'), screen.getByLabelText('Amount')].filter(
			(el) => el.getAttribute('tabindex') !== '-1',
		)

		expect(stops).toHaveLength(1)
	})
})

describe('PdfViewer highlight state scoping', () => {
	// The guard for why activation state lives in its own provider around the viewport
	// rather than on PdfViewerContext: the subtree the provider wraps must not re-render
	// when a region is activated, so the toolbar and the thumbnail rail (which sit outside
	// it and are re-rendered only by a PdfViewer render) cannot either. Asserted at the
	// provider, because that is where the bailout is observable: a component's own render
	// count is not reachable from outside it.
	it('activating a region does not re-render the subtree the provider wraps', () => {
		let wrappedRenders = 0

		function Wrapped() {
			wrappedRenders++

			return <RegionPress />
		}

		// A context consumer inside the wrapped subtree: it must still update, which is what
		// makes the bailout above it meaningful rather than merely inert.
		function RegionPress() {
			const { getRegions, activate } = usePdfViewerHighlightsContext()

			return (
				<button type="button" onClick={() => activate('total')}>
					{getRegions(1, sizedPages[0]).some((region) => region.active) ? 'active' : 'idle'}
				</button>
			)
		}

		// The provider takes what the document gives it, so no `<PdfViewer>` and no stub of
		// its context stand between this and the bailout under test. The layer is not
		// rendered here.
		renderUI(
			<PdfViewerHighlightsProvider
				highlights={highlights}
				onActiveHighlightIdChange={noop}
				activePage={sizedPages[0]}
				safePage={1}
				goToPage={noop}
			>
				<Wrapped />
			</PdfViewerHighlightsProvider>,
		)

		const rendersAfterMount = wrappedRenders

		expect(screen.getByRole('button')).toHaveTextContent('idle')

		fireEvent.click(screen.getByRole('button'))

		// The consumer saw the activation…
		expect(screen.getByRole('button')).toHaveTextContent('active')

		// …and the subtree it sits in did not re-render to deliver it.
		expect(wrappedRenders).toBe(rendersAfterMount)
	})
})

describe('PdfViewer chrome events', () => {
	/**
	 * The two toolbar switches report themselves.
	 *
	 * Because what they do is not only the viewer's business: a list beside it marks which of
	 * its rows can be located on the page, and a hidden overlay makes that mark a promise
	 * nothing keeps. Events rather than a controlled binding: the reader owns these two
	 * switches, and nothing outside should be able to turn them back on under them.
	 */
	it('reports the reader hiding and then showing the highlight overlay', () => {
		const onHighlightsVisibleChange = vi.fn()

		renderHighlights({ onHighlightsVisibleChange })

		// Shown to begin with, so the first press hides, which is what a consumer
		// mirroring this seeds its own state from.
		fireEvent.click(screen.getByLabelText('Highlights'))

		expect(onHighlightsVisibleChange).toHaveBeenCalledExactlyOnceWith(false)

		fireEvent.click(screen.getByLabelText('Highlights'))

		expect(onHighlightsVisibleChange).toHaveBeenLastCalledWith(true)
	})

	/**
	 * The whole of what the reader owns, on every change: the switch here, and the three
	 * settings the config dialog carries. A consumer that keeps the preference stores what
	 * arrives and hands it back as `magnifier`, so a report of only the field that moved
	 * would not be enough to do that with.
	 */
	it('reports the reader turning the magnifier off and then on', () => {
		const onValueChange = vi.fn()

		renderUI(<PdfViewer pages={sizedPages} magnifier={{ onValueChange }} />)

		fireEvent.click(screen.getByLabelText('Magnifier'))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith({
			enabled: false,
			zoom: 'md',
			size: 'md',
			delay: 'default',
		})

		fireEvent.click(screen.getByLabelText('Magnifier'))

		expect(onValueChange).toHaveBeenLastCalledWith({
			enabled: true,
			zoom: 'md',
			size: 'md',
			delay: 'default',
		})
	})

	/** The settings the consumer opened on, not the defaults, are what the report carries. */
	it('reports the settings the consumer asked for', () => {
		const onValueChange = vi.fn()

		renderUI(
			<PdfViewer
				pages={sizedPages}
				magnifier={{ zoom: 'lg', size: 'sm', delay: 'none', onValueChange }}
			/>,
		)

		fireEvent.click(screen.getByLabelText('Magnifier'))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith({
			enabled: false,
			zoom: 'lg',
			size: 'sm',
			delay: 'none',
		})
	})

	/**
	 * Both toggles keep their glyph and their name, so `aria-pressed` gives the state to a
	 * screen reader, and the fill gives it to a pointer user.
	 */
	it.each([
		{ control: 'highlight overlay', name: 'Highlights' },
		{ control: 'magnifier', name: 'Magnifier' },
	])('fills the $control toggle while it is on, and not once it is off', ({ name }) => {
		renderUI(
			<PdfViewer
				pages={sizedPages}
				magnifier
				highlights={highlights}
				onActiveHighlightIdChange={noop}
			/>,
		)

		const toggle = screen.getByRole('button', { name })

		// Both start on.
		expect(toggle).toBePressed()

		expect(toggle).toHaveAttribute('data-variant', 'soft')

		fireEvent.click(toggle)

		expect(toggle).toBeUnpressed()

		expect(toggle).toHaveAttribute('data-variant', 'plain')
	})
})

describe('PdfViewer fit', () => {
	// Under fit="width" the root fills the box of its host. The pane keeps the ratio of the
	// page, which gives the viewer its height in a host with no height. Without the ratio,
	// such a viewer collapsed to its toolbar and a strip.
	it('fills its host box under fit="width", and keeps the page ratio for a host with no height', () => {
		const { container } = renderUI(<PdfViewer pages={sizedPages} fit="width" />)

		expect(bySlot(container, 'pdf-viewer')).toHaveClass('h-full')

		expect(getSlot(container, 'pdf-viewer-pane').style.aspectRatio).not.toBe('')
	})

	it('shows no fit-to-width button by default', () => {
		renderUI(<PdfViewer pages={sizedPages} />)

		expect(screen.queryByLabelText('Fit to width')).not.toBeInTheDocument()
	})

	// The button changes the width of the page, and not the height of the viewer: the pane
	// keeps the ratio of the page, and the root takes no height from its host.
	it('fits the page to the width of the viewport on fit to width, and reset zoom returns', () => {
		const { container } = renderUI(<PdfViewer pages={sizedPages} fitToWidth />)

		const frame = getSlot(container, 'pdf-viewer-page-frame')

		const pane = getSlot(container, 'pdf-viewer-pane')

		const paneRatio = pane.style.aspectRatio

		expect(frame.style.width).toContain('min(')

		fireEvent.click(screen.getByLabelText('Fit to width'))

		expect(frame.style.width).not.toContain('min(')

		expect(bySlot(container, 'pdf-viewer-viewport')).toHaveClass('scrollbar-gutter-stable')

		expect(pane.style.aspectRatio).toBe(paneRatio)

		expect(bySlot(container, 'pdf-viewer')).not.toHaveClass('h-full')

		expect(screen.getByLabelText('Fit to width')).toBePressed()

		fireEvent.click(screen.getByLabelText('Reset zoom'))

		expect(frame.style.width).toContain('min(')

		expect(bySlot(container, 'pdf-viewer-viewport')).not.toHaveClass('scrollbar-gutter-stable')

		expect(screen.getByLabelText('Fit to width')).toBeUnpressed()
	})

	// The toggle turns off: a second press fits the whole page again.
	it('fits the whole page on a second press of fit to width', () => {
		const { container } = renderUI(<PdfViewer pages={sizedPages} fitToWidth />)

		const frame = getSlot(container, 'pdf-viewer-page-frame')

		const toggle = screen.getByLabelText('Fit to width')

		fireEvent.click(toggle)

		expect(toggle).toBePressed()

		fireEvent.click(toggle)

		expect(toggle).toBeUnpressed()

		expect(frame.style.width).toContain('min(')
	})

	// Under fit="width" the toggle starts pressed. A press fits the whole page in the height
	// that the host gives, and Reset zoom returns to the width fit.
	it('fits the whole page from fit="width" on a press of fit to width', () => {
		const { container } = renderUI(<PdfViewer pages={sizedPages} fit="width" fitToWidth />)

		const frame = getSlot(container, 'pdf-viewer-page-frame')

		const toggle = screen.getByLabelText('Fit to width')

		expect(toggle).toBePressed()

		fireEvent.click(toggle)

		expect(toggle).toBeUnpressed()

		expect(frame.style.width).toContain('min(')

		expect(bySlot(container, 'pdf-viewer')).toHaveClass('h-full')

		fireEvent.click(screen.getByLabelText('Reset zoom'))

		expect(toggle).toBePressed()
	})

	it('sizes itself from the page ratio under fit="page", taking no height from its host', () => {
		const { container } = renderUI(<PdfViewer pages={sizedPages} />)

		expect(bySlot(container, 'pdf-viewer')).not.toHaveClass('h-full')
	})
})

describe('PdfViewer zoom menu', () => {
	async function openZoomMenu(props: Partial<PdfViewerProps> = {}) {
		const user = setupUser()

		renderUI(<PdfViewer pages={pages} zoomLevels={[0.5, 1, 2]} zoomControls="menu" {...props} />)

		await user.click(screen.getByRole('button', { name: 'Zoom' }))

		return user
	}

	const item = (name: string) => screen.getByRole('menuitem', { name })

	it('puts the zoom controls in the menu of one button', async () => {
		await openZoomMenu()

		expect(screen.getAllByRole('menuitem').map((row) => row.textContent)).toEqual([
			'Zoom in',
			'Zoom out',
			'Reset zoom',
		])

		for (const name of ['Zoom in', 'Zoom out', 'Reset zoom']) {
			expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
		}

		// The page is at its reset zoom, so a reset changes nothing.
		expect(item('Reset zoom')).toHaveAttribute('aria-disabled', 'true')
	})

	it('stays open for the steps, stops at each end, and closes on a reset', async () => {
		const user = await openZoomMenu()

		await user.click(item('Zoom in'))

		expect(item('Zoom in')).toHaveAttribute('aria-disabled', 'true')

		await user.click(item('Zoom out'))

		await user.click(item('Zoom out'))

		expect(item('Zoom out')).toHaveAttribute('aria-disabled', 'true')

		expect(item('Zoom in')).not.toHaveAttribute('aria-disabled', 'true')

		await user.click(item('Reset zoom'))

		await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())

		await user.click(screen.getByRole('button', { name: 'Zoom' }))

		expect(item('Reset zoom')).toHaveAttribute('aria-disabled', 'true')
	})

	it('holds the fit-to-width toggle where the viewer offers it', async () => {
		const user = await openZoomMenu({ fitToWidth: true })

		const toggle = () => screen.getByRole('menuitemcheckbox', { name: 'Fit to width' })

		expect(toggle()).toBeUnchecked()

		await user.click(toggle())

		expect(toggle()).toBeChecked()

		await user.click(toggle())

		expect(toggle()).toBeUnchecked()
	})

	it.each(['menu', 'buttons'] as const)(
		'gives each control its own icon with the %s layout',
		async (zoomControls) => {
			const user = setupUser()

			renderUI(
				<PdfViewer
					pages={pages}
					zoomControls={zoomControls}
					fitToWidth
					magnifier
					search
					data={[]}
				/>,
			)

			if (zoomControls === 'menu') await user.click(screen.getByRole('button', { name: 'Zoom' }))

			const icons = Array.from(document.body.querySelectorAll('svg'), (icon) => icon.innerHTML)

			expect(icons.length).toBeGreaterThan(6)

			expect(new Set(icons).size).toBe(icons.length)
		},
	)

	it('is a menu of its button for the keyboard: a name, the first row, and the focus back', async () => {
		const user = setupUser()

		renderUI(<PdfViewer pages={pages} zoomControls="menu" />)

		const trigger = screen.getByRole('button', { name: 'Zoom' })

		act(() => trigger.focus())

		await user.keyboard('{Enter}')

		expect(await screen.findByRole('menu', { name: 'Zoom' })).toBeInTheDocument()

		await waitFor(() => expect(item('Zoom in')).toHaveFocus())

		await user.keyboard('{Escape}')

		await waitFor(() => expect(trigger).toHaveFocus())

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('stays a dropdown on a phone, because a sheet covers the page', async () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		await openZoomMenu()

		expect(screen.getByRole('menu')).toBeInTheDocument()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it.each([
		{ control: 'Zoom', role: 'menu' },
		{ control: 'Search', role: 'dialog' },
	])(
		'closes $control when the document leaves, and keeps it closed for the next',
		async ({ control, role }) => {
			const user = setupUser()

			const viewer = (next: Partial<PdfViewerProps>) => <PdfViewer zoomControls="menu" {...next} />

			const data = [{ page: 1, text: 'Total', rect: { x: 0, y: 0, width: 1, height: 1 } }]

			const { rerender } = renderUI(viewer({ pages, data }))

			await user.click(screen.getByRole('button', { name: control }))

			expect(await screen.findByRole(role)).toBeInTheDocument()

			rerender(viewer({ src: '/next.pdf', data }))

			await waitFor(() => expect(screen.queryByRole(role)).not.toBeInTheDocument())

			rerender(viewer({ pages, data }))

			expect(screen.getByRole('button', { name: control })).toBeEnabled()

			await act(async () => {})

			expect(screen.queryByRole(role)).not.toBeInTheDocument()
		},
	)

	it('stays closed when the buttons take its place and it comes back', async () => {
		const { rerender } = renderUI(<PdfViewer pages={pages} zoomControls="menu" />)

		await setupUser().click(screen.getByRole('button', { name: 'Zoom' }))

		expect(await screen.findByRole('menu')).toBeInTheDocument()

		rerender(<PdfViewer pages={pages} zoomControls="buttons" />)

		rerender(<PdfViewer pages={pages} zoomControls="menu" />)

		expect(screen.getByRole('button', { name: 'Zoom' })).toBeEnabled()

		await act(async () => {})

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})
})
