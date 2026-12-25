import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { PdfViewerProps } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import { allBySlot, bySlot, noop, present, renderUI, screen, setupUser, waitFor } from '../helpers'
import { whitePage } from './helpers/pdf-viewer'
import { settledRect } from './helpers/sample'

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

		await waitFor(() => {
			const region = present(
				view.container.querySelector('[data-pdf-highlight-id="far"]'),
				'the region',
			).getBoundingClientRect()

			const port = view.viewport.getBoundingClientRect()

			expect(region.top).toBeGreaterThanOrEqual(port.top)

			expect(region.bottom).toBeLessThanOrEqual(port.bottom)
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
