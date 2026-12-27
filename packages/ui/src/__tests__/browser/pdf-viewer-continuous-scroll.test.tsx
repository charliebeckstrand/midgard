import { useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { makeInvoicePdf } from '../../__benchmarks__/browser/pdf-fixtures'
import type { PdfViewerProps } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import {
	allBySlot,
	attach,
	bySlot,
	frames,
	noop,
	present,
	renderUI,
	screen,
	setupUser,
	waitFor,
} from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'
import { press } from './helpers/drag'
import { openSearch, servePdfFor, whitePage } from './helpers/pdf-viewer'
import { settledRect } from './helpers/sample'
import { budget } from './helpers/wall-clock'

/** Eight Letter pages, and a short last page that cannot reach the middle of the view. */
const pages = Array.from({ length: 9 }, (_, index) => ({
	id: index + 1,
	src: whitePage(),
	width: 612,
	height: index === 8 ? 200 : 792,
}))

/** A box in the lower part of a page. */
const lowBox = { x: 0.1, y: 0.85, width: 0.4, height: 0.05 }

function Viewer(props: Partial<PdfViewerProps>) {
	return (
		<div style={{ width: 500 }}>
			<PdfViewer pages={pages} scroll="continuous" thumbnails="sheet" {...props} />
		</div>
	)
}

/** Renders the viewer, and gives its scroll box and the readers of its pages. */
function renderColumn(props: Partial<PdfViewerProps> = {}) {
	const view = renderUI(<Viewer {...props} />)

	const viewport = present(bySlot(view.container, 'pdf-viewer-viewport'), 'the viewport')

	const box = (page: number) =>
		present(viewport.querySelector(`[data-index="${page - 1}"]`), `page ${page}`)

	/** The top of a page in the scroll box, in px. */
	const top = (page: number) =>
		Math.round(box(page).getBoundingClientRect().top - viewport.getBoundingClientRect().top)

	/** The part of a page over the middle of the view. */
	const readMiddle = (page: number) => {
		const { height } = box(page).getBoundingClientRect()

		return (viewport.clientHeight / 2 - top(page)) / height
	}

	const drawn = () =>
		pages.flatMap(({ id }) =>
			box(id).querySelector('[data-slot="pdf-viewer-page-frame"]') ? [id] : [],
		)

	return { ...view, viewport, top, readMiddle, drawn }
}

/** Fails unless the node of `selector` is in the view of the scroll box as a whole. */
function expectInView(viewport: HTMLElement, selector: string) {
	const box = present(viewport.querySelector(selector), selector).getBoundingClientRect()

	const port = viewport.getBoundingClientRect()

	// A scroll offset can round to a whole pixel.
	expect(box.top).toBeGreaterThanOrEqual(port.top - 1)

	expect(box.bottom).toBeLessThanOrEqual(port.bottom + 1)
}

const current = () => screen.getByLabelText('Current page').textContent

describe('PdfViewer continuous scroll', () => {
	it('makes the page at the middle of the view current, and draws only the pages near it', async () => {
		const onPageChange = vi.fn()

		const { viewport, drawn } = renderColumn({ onPageChange })

		await waitFor(() => expect(drawn()).toEqual([1, 2]))

		const height = viewport.clientHeight

		viewport.scrollTop = height * 3.6

		await waitFor(() => expect(current()).toBe('5'))

		expect(onPageChange).toHaveBeenLastCalledWith(5)

		await waitFor(() => expect(drawn()).toEqual([4, 5, 6]))

		// Each page out of view keeps its box and its name.
		expect(screen.getAllByRole('img')).toHaveLength(pages.length)
	})

	it('scrolls to the start of the page that the reader picks, also the page on screen', async () => {
		const { container, viewport, top } = renderColumn({ thumbnails: 'rail' })

		const user = setupUser()

		const start = top(1)

		const pick = (page: number) =>
			user.click(
				present(allBySlot(container, 'pdf-viewer-thumbnail')[page - 1], `thumbnail ${page}`),
			)

		await pick(4)

		await waitFor(() => expect(top(4)).toBe(start))

		viewport.scrollTop += 60

		await waitFor(() => expect(top(4)).toBe(start - 60))

		await pick(4)

		await waitFor(() => expect(top(4)).toBe(start))

		// The short last page stops below the middle of the view, and it is current all the same.
		await user.click(screen.getByLabelText('Current page'))

		await user.click(await screen.findByRole('option', { name: 'Page 9' }))

		await waitFor(() => expect(current()).toBe('9'))

		expect(viewport.scrollTop).toBe(viewport.scrollHeight - viewport.clientHeight)

		expect(top(9)).toBeGreaterThan(viewport.clientHeight / 2)

		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

		expect(current()).toBe('9')
	})

	it('opens at the default page, and follows a page that the consumer sets', async () => {
		const { top } = renderColumn({ defaultPage: 3 })

		const start = top(3)

		expect(start).toBeLessThan(40)

		expect(current()).toBe('3')

		function Driven() {
			const [page, setPage] = useState(1)

			return (
				<>
					<button type="button" onClick={() => setPage(6)}>
						Set
					</button>
					<Viewer page={page} onPageChange={setPage} aria-label="Driven" />
				</>
			)
		}

		renderUI(<Driven />)

		await setupUser().click(screen.getByRole('button', { name: 'Set' }))

		const driven = screen.getByRole('region', { name: 'Driven' })

		const viewport = present(bySlot(driven, 'pdf-viewer-viewport'), 'the viewport')

		const sixth = present(viewport.querySelector('[data-index="5"]'), 'page 6')

		expect(
			Math.round(sixth.getBoundingClientRect().top - viewport.getBoundingClientRect().top),
		).toBe(start)
	})

	it('keeps the place of the reader when the pages change size', async () => {
		const { viewport, readMiddle } = renderColumn()

		const user = setupUser()

		viewport.scrollTop = viewport.clientHeight * 4.7

		await waitFor(() => expect(current()).toBe('6'))

		const place = readMiddle(6)

		for (const name of ['Zoom in', 'Zoom in', 'Reset zoom', 'Zoom out', 'Zoom out']) {
			await user.click(screen.getByRole('button', { name }))

			await waitFor(() => expect(readMiddle(6)).toBeCloseTo(place, 1))

			expect(current()).toBe('6')
		}
	})

	it('keeps the height of the viewer while it scrolls past a page of another size', async () => {
		const { viewport } = renderColumn()

		const height = viewport.clientHeight

		viewport.scrollTop = viewport.scrollHeight

		await waitFor(() => expect(current()).toBe('8'))

		viewport.scrollTop = 0

		await waitFor(() => expect(current()).toBe('1'))

		// A turned page is wider than it is high, also where it is the first page.
		await setupUser().click(screen.getByRole('button', { name: 'Rotate' }))

		expect(viewport.clientHeight).toBe(height)
	})

	it('scrolls to a region on a page out of view, and moves nothing for one in view', async () => {
		const highlights = [
			{ id: 'near', page: 2, rect: { ...lowBox, y: 0.05 }, label: 'Near' },
			{ id: 'far', page: 7, rect: lowBox, label: 'Far' },
		]

		const view = renderColumn({ highlights, activeHighlightId: null })

		view.viewport.scrollTop = view.viewport.clientHeight * 0.4

		await waitFor(() => expect(view.drawn()).toContain(2))

		const offset = view.viewport.scrollTop

		view.rerender(<Viewer highlights={highlights} activeHighlightId="near" />)

		await waitFor(() =>
			expect(view.container.querySelector('[data-pdf-highlight-id="near"]')).not.toBeNull(),
		)

		expect(view.viewport.scrollTop).toBe(offset)

		expect(current()).toBe('1')

		view.rerender(<Viewer highlights={highlights} activeHighlightId="far" />)

		await waitFor(() => expect(current()).toBe('7'))

		await waitFor(() => expectInView(view.viewport, '[data-pdf-highlight-id="far"]'))
	})

	it.each([
		['the page that the viewer opens at', 1, 1],
		['the next page, near the view', 1, 2],
		['a page far from the view', 1, 7],
		['a later page that the viewer opens at', 4, 4],
	])(
		'scrolls to a region low on %s, where a page is taller than the view',
		async (_, defaultPage, page) => {
			const { viewport } = renderColumn({
				defaultPage,
				defaultZoom: 2,
				highlights: [{ id: 'low', page, rect: lowBox, label: 'Low' }],
				defaultActiveHighlightId: 'low',
			})

			await waitFor(() => expectInView(viewport, '[data-pdf-highlight-id="low"]'))
		},
	)

	it('stays at a region that the reveal scrolled to, on a page drawn below the view', async () => {
		const props = {
			defaultZoom: 2,
			highlights: [{ id: 'low', page: 2, rect: lowBox, label: 'Low' }],
			activeHighlightId: null,
		}

		const { viewport, drawn, top, rerender } = renderColumn(props)

		await waitFor(() => expect(drawn()).toContain(1))

		viewport.scrollTop = top(2) - viewport.clientHeight - 60

		await waitFor(() => expect(drawn()).toContain(2))

		expect(top(2)).toBeGreaterThan(viewport.clientHeight)

		rerender(<Viewer {...props} activeHighlightId="low" />)

		await waitFor(() => expectInView(viewport, '[data-pdf-highlight-id="low"]'))
	})

	it('scrolls to a match low on the next page, where a page is taller than the view', async () => {
		const data = [1, 2, 7].map((page) => ({ page, text: 'Total', rect: lowBox }))

		const { viewport } = renderColumn({ data, defaultZoom: 2 })

		const user = setupUser()

		await user.click(screen.getByRole('button', { name: 'Search' }))

		await user.keyboard('total')

		for (const page of [1, 2, 7]) {
			await waitFor(() => expectInView(viewport, `[data-index="${page - 1}"] [data-current]`))

			await user.keyboard('{Enter}')
		}
	})

	it('draws the pages near the view of a new document with as many pages', async () => {
		const view = renderColumn()

		await waitFor(() => expect(view.drawn()).toEqual([1, 2]))

		view.rerender(<Viewer pages={pages.map((page) => ({ ...page, id: `new-${page.id}` }))} />)

		// The observer reports the boxes that went away.
		await frames()

		await waitFor(() => expect(view.drawn()).toEqual([1, 2]))
	})

	it('scrolls to the current page again when the pages come back', async () => {
		const view = renderColumn({ defaultZoom: 2 })

		view.viewport.scrollTop = view.viewport.scrollHeight * 0.65

		await waitFor(() => expect(current()).toBe('6'))

		// One page at a time removes the column, and its page is taller than the view.
		view.rerender(<Viewer scroll="page" defaultZoom={2} />)

		expect(view.viewport.scrollTop).toBe(0)

		view.rerender(<Viewer defaultZoom={2} />)

		expect(current()).toBe('6')

		expect(view.top(6)).toBeLessThan(40)

		expect(view.top(6)).toBeGreaterThanOrEqual(0)
	})

	it('opens each page at its start, one page at a time, and still scrolls to a region on it', async () => {
		const highlights = [{ id: 'low', page: 3, rect: lowBox, label: 'Low' }]

		const props = { scroll: 'page', defaultZoom: 2, highlights } as const

		const { viewport, rerender } = renderColumn({ ...props, activeHighlightId: null })

		viewport.scrollTop = viewport.scrollHeight

		const end = viewport.scrollTop

		expect(end).toBeGreaterThan(100)

		// A change that turns no page keeps the scroll.
		await setupUser().click(screen.getByRole('button', { name: 'Rotate' }))

		expect(viewport.scrollTop).toBeGreaterThan(100)

		await setupUser().click(screen.getByLabelText('Current page'))

		await setupUser().click(await screen.findByRole('option', { name: 'Page 2' }))

		await waitFor(() => expect(current()).toBe('2'))

		expect(viewport.scrollTop).toBe(0)

		rerender(<Viewer {...props} activeHighlightId="low" />)

		await waitFor(() => expectInView(viewport, '[data-pdf-highlight-id="low"]'))
	})

	it('opens a new document at its start, one page at a time, and keeps the scroll when pages arrive', async () => {
		const props = { scroll: 'page', defaultZoom: 2 } as const

		const { viewport, rerender } = renderColumn(props)

		viewport.scrollTop = 200

		rerender(<Viewer {...props} pages={[...pages, { ...pages[0], id: 10, src: whitePage() }]} />)

		expect(viewport.scrollTop).toBe(200)

		rerender(
			<Viewer {...props} pages={pages.map((page) => ({ ...page, src: `${page.src}#new` }))} />,
		)

		expect(viewport.scrollTop).toBe(0)
	})

	it('opens a document of the cache at its start, and keeps the scroll of one that loads', async () => {
		const [first, second] = [servePdfFor(makeInvoicePdf(1)), servePdfFor(makeInvoicePdf(2))]

		const viewer = (src: string) => (
			<Viewer pages={undefined} src={src} scroll="page" defaultZoom={2} />
		)

		const { container, rerender } = renderUI(viewer(first))

		const viewport = present(bySlot(container, 'pdf-viewer-viewport'), 'the viewport')

		const ready = (total: number) =>
			waitFor(
				() =>
					expect(bySlot(container, 'pdf-viewer-page-status')).toHaveTextContent(
						`Page 1 of ${total}`,
					),
				{ timeout: budget(10_000) },
			)

		// The placeholder has the size of the page, so the reader can scroll it.
		viewport.scrollTop = 200

		expect(bySlot(container, 'pdf-viewer-page-status')).not.toHaveTextContent('Page 1')

		await ready(1)

		expect(viewport.scrollTop).toBe(200)

		rerender(viewer(second))

		await ready(2)

		viewport.scrollTop = 200

		rerender(viewer(first))

		await ready(1)

		expect(viewport.scrollTop).toBe(0)
	})

	it('turns to the page of a region under a hidden overlay, where a part of the page is in view', async () => {
		const props = {
			highlights: [
				{ id: 'one', page: 1, rect: lowBox, label: 'One' },
				{ id: 'two', page: 2, rect: lowBox, label: 'Two' },
			],
		}

		const { viewport, top, rerender } = renderColumn({ ...props, activeHighlightId: null })

		await setupUser().click(screen.getByRole('button', { name: 'Highlights' }))

		viewport.scrollTop = 60

		expect(top(2)).toBeLessThan(viewport.clientHeight)

		// The current page is in view already, so its place holds.
		rerender(<Viewer {...props} activeHighlightId="one" />)

		await frames()

		expect(viewport.scrollTop).toBe(60)

		rerender(<Viewer {...props} activeHighlightId="two" />)

		await waitFor(() => expect(current()).toBe('2'))
	})

	it('scrolls on with PageDown after the page of the focused region leaves the view', async () => {
		const { viewport, drawn } = renderColumn({
			highlights: [{ id: 'first', page: 1, rect: { ...lowBox, y: 0.1 }, label: 'First' }],
			defaultActiveHighlightId: 'first',
			onActiveHighlightIdChange: noop,
		})

		const region = await screen.findByRole('button', { name: 'First' })

		await waitFor(() => expect(bySlot(document, 'pdf-viewer-highlight-label')).not.toBeNull())

		region.focus()

		for (const page of [2, 3, 4, 5]) {
			const offset = viewport.scrollTop

			await userEvent.keyboard('{PageDown}')

			await waitFor(() => expect(viewport.scrollTop).toBeGreaterThan(offset + 100))

			// The next key waits for the end of this scroll.
			await waitFor(() => expect(Number(current())).toBeGreaterThanOrEqual(page - 1))

			await settledRect(present(viewport.querySelector('[data-index="8"]'), 'the last page'))
		}

		expect(region).toHaveFocus()

		await waitFor(() => expect(drawn()).not.toContain(2))

		// The name of a region is outside the viewport on screen, so it goes with the view.
		await waitFor(() => expect(bySlot(document, 'pdf-viewer-highlight-label')).toBeNull())

		region.blur()

		await waitFor(() => expect(drawn()).not.toContain(1))
	})

	describe('over the text of a document', () => {
		/** Renders `count` pages of a document, and finds a run of a page by the start of its text. */
		function renderDocument(count: number, props: Partial<PdfViewerProps> = {}) {
			onTestFinished(() => document.getSelection()?.removeAllRanges())

			const { container } = renderUI(
				<div style={{ width: 500, height: 600 }}>
					<PdfViewer
						src={servePdfFor(makeInvoicePdf(count))}
						scroll="continuous"
						thumbnails="sheet"
						{...props}
					/>
				</div>,
			)

			const viewport = present(bySlot(container, 'pdf-viewer-viewport'), 'the viewport')

			const page = (number: number) => viewport.querySelector(`[data-index="${number - 1}"]`)

			const findRun = (number: number, text: string) =>
				waitFor(
					() => {
						const runs = page(number)?.querySelectorAll<HTMLElement>(
							'[data-slot="pdf-viewer-text-layer"] span',
						)

						return present(
							[...(runs ?? [])].find((run) => run.textContent?.startsWith(text)),
							`${text} on page ${number}`,
						)
					},
					{ timeout: budget(10_000) },
				)

			/** Presses on the first line of page 1. */
			const pressFirst = async () => {
				const from = await findRun(1, 'Linehaul segment 1,')

				from.id = 'from'

				await press('#from', { x: 0.01, y: 0.5 })
			}

			return { container, viewport, page, findRun, pressFirst }
		}

		const selected = () => String(document.getSelection())

		it('keeps the selected text of a page out of view, also when its image goes', async () => {
			// More pages than the rasters that the cache keeps.
			const { viewport, page, findRun, pressFirst } = renderDocument(12)

			await pressFirst()

			await userEvent.hover(await findRun(1, 'Linehaul segment 3,'))

			await waitFor(() => expect(selected()).toContain('Linehaul segment 2,'))

			await commands.releasePointer()

			const before = selected()

			const image = (number: number) =>
				page(number)?.querySelector('[data-slot="pdf-viewer-page-image"]') ?? null

			for (let number = 2; number <= 12; number++) {
				page(number)?.scrollIntoView()

				await waitFor(() => expect(image(number)).not.toBeNull(), { timeout: budget(10_000) })
			}

			await waitFor(() => expect(image(1)).toBeNull())

			expect(selected()).toBe(before)

			viewport.scrollTop = 0

			await waitFor(() => expect(image(1)).not.toBeNull(), { timeout: budget(10_000) })

			expect(selected()).toBe(before)

			document.getSelection()?.removeAllRanges()

			page(12)?.scrollIntoView()

			await waitFor(() =>
				expect(page(1)?.querySelector('[data-slot="pdf-viewer-page-frame"]')).toBeNull(),
			)
		})

		it('selects each page between the two ends of a selection', async () => {
			const { page, findRun } = renderDocument(8)

			const start = present(await findRun(1, 'Linehaul segment 1,'), 'the start')

			// The end is on a page that never came near the view.
			document.getSelection()?.setBaseAndExtent(start, 0, present(page(8), 'page 8'), 0)

			await waitFor(
				() => {
					for (const number of [2, 3, 4, 5, 6, 7]) {
						expect(selected()).toContain(`Page ${number} of 8`)
					}
				},
				{ timeout: budget(10_000) },
			)
		})

		it('selects no OCR text between two pages', async () => {
			const { viewport, findRun, pressFirst } = renderDocument(3, {
				defaultZoom: 0.5,
				data: [1, 2].map((page) => ({ page, text: 'Scanned', rect: lowBox })),
			})

			await pressFirst()

			await userEvent.hover(await findRun(2, 'Linehaul segment 3,'))

			await waitFor(() => expect(selected()).toContain('Page 2 of 3'))

			// While the button is down, the viewport lets only the text of the document take a selection.
			await commands.releasePointer()

			await waitFor(() => expect(viewport.querySelector('[data-selecting]')).toBeNull())

			expect(selected()).not.toContain('Scanned')
		})

		it('turns to the page of a match that has no mark, where a part of the page is in view', async () => {
			const { container, viewport, page, findRun } = renderDocument(4, {
				search: { highlight: false },
			})

			await findRun(1, 'Linehaul segment 1,')

			viewport.scrollTop = 60

			await waitFor(() =>
				expect(present(page(2), 'page 2').getBoundingClientRect().top).toBeLessThan(
					viewport.getBoundingClientRect().bottom,
				),
			)

			expect(current()).toBe('1')

			const { status } = await openSearch(container, 'Page 2 of 4')

			expect(status).toHaveTextContent('1 of 1')

			await waitFor(() => expect(current()).toBe('2'))
		})
	})

	describe('over server markup', () => {
		/** Paints the server markup of a viewer, and gives its scroll box and the hydration. */
		function renderServer(props: Partial<PdfViewerProps>) {
			const element = <Viewer {...props} />

			const container = attach(serverMarkup(element))

			const viewport = present(bySlot(container, 'pdf-viewer-viewport'), 'the viewport')

			const box = (page: number) =>
				present(viewport.querySelector(`[data-index="${page - 1}"]`), `page ${page}`)

			return { viewport, box, hydrate: () => hydrate(container, element) }
		}

		it('shows no page until the hydration has scrolled to a later page', async () => {
			const { viewport, box, hydrate } = renderServer({ defaultPage: 4 })

			expect(box(1)).not.toBeVisible()

			// A scroll of the empty pane is not a place in the document.
			viewport.scrollTop = viewport.clientHeight * 1.2

			const { consoleError } = hydrate()

			expect(consoleError).not.toHaveBeenCalled()

			expect(box(4)).toBeVisible()

			const top = box(4).getBoundingClientRect().top - viewport.getBoundingClientRect().top

			expect(top).toBeLessThan(40)

			expect(top).toBeGreaterThanOrEqual(0)

			expect(current()).toBe('4')

			// The pages near the view draw, on each side.
			await waitFor(() => {
				for (const page of [3, 4, 5]) {
					expect(bySlot(box(page), 'pdf-viewer-page-frame')).not.toBeNull()
				}
			})
		})

		it('hides the image of a later page that is in the first view', () => {
			const { box, hydrate } = renderServer({ defaultPage: 2, defaultZoom: 0.5 })

			const image = present(box(2).querySelector('img'), 'the image of page 2')

			// Not `toBeVisible`: it fails for a hidden ancestor, also where the image overrides it.
			expect(getComputedStyle(image).visibility).toBe('hidden')

			hydrate()

			expect(getComputedStyle(image).visibility).toBe('visible')
		})

		it('scrolls to a region low on a later page that is taller than the view', async () => {
			const { viewport, hydrate } = renderServer({
				defaultPage: 4,
				defaultZoom: 2,
				highlights: [{ id: 'low', page: 4, rect: lowBox, label: 'Low' }],
				defaultActiveHighlightId: 'low',
			})

			hydrate()

			await waitFor(() => expectInView(viewport, '[data-pdf-highlight-id="low"]'))
		})

		it('keeps the place that the reader scrolled to before the hydration', async () => {
			const { viewport, box, hydrate } = renderServer({})

			expect(box(1)).toBeVisible()

			viewport.scrollTop = viewport.clientHeight * 1.2

			const offset = viewport.scrollTop

			hydrate()

			await frames()

			expect(viewport.scrollTop).toBe(offset)

			expect(current()).toBe('2')
		})
	})

	it('marks the matches on each page in view, and does not scroll to them without navigate', async () => {
		const data = [1, 2, 7].map((page) => ({ page, text: 'Total', rect: lowBox }))

		const { container, viewport, drawn } = renderColumn({ data, search: { navigate: false } })

		await waitFor(() => expect(drawn()).toEqual([1, 2]))

		const user = setupUser()

		await user.click(screen.getByRole('button', { name: 'Search' }))

		await user.keyboard('total')

		await waitFor(() => expect(allBySlot(container, 'pdf-viewer-search-hits')).toHaveLength(2))

		const scrollTo = vi.spyOn(viewport, 'scrollTo')

		await user.keyboard('{Enter}')

		await waitFor(() =>
			expect(
				viewport.querySelector(
					'[data-index="1"] [data-slot="pdf-viewer-search-hits"] [data-current]',
				),
			).not.toBeNull(),
		)

		expect(scrollTo).not.toHaveBeenCalled()

		// The match is in view later, because the reader scrolls there.
		await user.keyboard('{Enter}')

		viewport.scrollTop = viewport.clientHeight * 5.7

		await waitFor(() => expect(current()).toBe('7'))

		await waitFor(() =>
			expect(viewport.querySelector('[data-index="6"] [data-current]')).not.toBeNull(),
		)

		expect(scrollTo).not.toHaveBeenCalled()
	})

	it('clears the selection on a click where the selected region is on a page not drawn', async () => {
		const onActiveHighlightIdChange = vi.fn()

		const { viewport, drawn } = renderColumn({
			highlights: [{ id: 'first', page: 1, rect: lowBox, label: 'First' }],
			defaultActiveHighlightId: 'first',
			onActiveHighlightIdChange,
		})

		viewport.scrollTop = viewport.clientHeight * 5

		await waitFor(() => expect(drawn()).not.toContain(1))

		await userEvent.click(viewport, { position: { x: 250, y: viewport.clientHeight / 2 } })

		expect(onActiveHighlightIdChange).toHaveBeenCalledWith(null)
	})

	it('keeps the selection on a click on its name, also where another page has regions', async () => {
		const highlights = [
			{ id: 'first', page: 1, rect: lowBox, label: 'First' },
			{ id: 'second', page: 2, rect: { ...lowBox, y: 0.2 }, label: 'Second' },
		]

		const { container, viewport } = renderColumn({
			highlights,
			defaultActiveHighlightId: 'second',
			onActiveHighlightIdChange: noop,
		})

		viewport.scrollTop = viewport.clientHeight * 0.4

		const region = (id: string) =>
			present(container.querySelector(`[data-pdf-highlight-id="${id}"]`), `region ${id}`)

		await waitFor(() => {
			region('first')

			expect(region('second')).toHaveAttribute('aria-current', 'true')
		})

		const name = await waitFor(() =>
			present(bySlot(document, 'pdf-viewer-highlight-label'), 'the name of the region'),
		)

		const rect = (await settledRect(name)).getBoundingClientRect()

		await userEvent.click(viewport, {
			position: {
				x: rect.left + rect.width / 2 - viewport.getBoundingClientRect().left,
				y: rect.top + rect.height / 2 - viewport.getBoundingClientRect().top,
			},
		})

		expect(region('second')).toHaveAttribute('aria-current', 'true')

		// A click on the page puts the selection down.
		await userEvent.click(viewport, { position: { x: 250, y: viewport.clientHeight - 60 } })

		expect(region('second')).not.toHaveAttribute('aria-current')
	})
})
