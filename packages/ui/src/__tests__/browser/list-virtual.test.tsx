import { Profiler } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { DrawerBody } from '../../components/drawer'
import { List, ListItem } from '../../components/list'
import { frames, getSlot, present, renderUI, waitFor } from '../helpers'

/**
 * The window of a long List in a scroll region, in a real browser.
 *
 * The list windows its rows over the scroller of its scroll region. Each rule
 * here is layout: a row height, a gap, a scroll offset, and the content above
 * the list. jsdom lays nothing out, so its window never holds a row.
 */

const COUNT = 200

/**
 * Rows of one line in the height that CSS gives a windowed row, which is taller
 * than the first guess of the window. The window thus must read the height of
 * a row, and not keep its guess.
 */
const items = Array.from({ length: COUNT }, (_, index) => ({
	id: `row-${index}`,
	label: `Row ${index}`,
}))

type Item = (typeof items)[number]

function Rows() {
	return (
		<List items={items} getKey={(item: Item) => item.id}>
			{(item) => <ListItem href={`#${item.id}`}>{item.label}</ListItem>}
		</List>
	)
}

/** A scroll region with content above the list, as a drawer body holds a picker over it. */
function Frame() {
	return (
		<DrawerBody style={{ height: 300, width: 360 }}>
			<div style={{ height: 120 }}>Content above</div>

			<Rows />
		</DrawerBody>
	)
}

const getRegion = (container: HTMLElement) =>
	present(container.querySelector<HTMLElement>('[data-scroll-region]'), 'the scroll region')

const getRows = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLElement>('[data-slot="list-item"]'))

/** Renders the frame and waits for its first row. */
async function renderFrame() {
	const { container } = renderUI(<Frame />)

	await waitFor(() => expect(getRows(container).length).toBeGreaterThan(0))

	return { container, region: getRegion(container) }
}

/** Scrolls the region to `top` and waits for the window to follow. */
async function scrollTo(region: HTMLElement, top: number) {
	region.scrollTop = top

	region.dispatchEvent(new Event('scroll'))

	await frames()
}

describe('a virtual list', () => {
	it('renders a window and names each row by its place in the whole list', async () => {
		const { container } = renderUI(<Frame />)

		await waitFor(() => {
			const rows = getRows(container)

			expect(rows.length).toBeGreaterThan(0)

			expect(rows.length).toBeLessThan(40)
		})

		const first = getRows(container)[0]

		expect(first).toHaveAttribute('aria-posinset', '1')

		expect(first).toHaveAttribute('aria-setsize', String(COUNT))
	})

	it('moves the rows in view by exactly the distance scrolled', async () => {
		const { container, region } = await renderFrame()

		// A step shorter than a row, so each row the window adds or drops lands
		// between the two reads. A window that placed its rows without the gap
		// would shift the rows in view by one gap each time.
		const step = 37

		for (let at = 0; at < 60; at++) {
			const box = region.getBoundingClientRect()

			const tracked = getRows(container).find(
				(row) => row.getBoundingClientRect().top >= box.top + step,
			)

			const place = tracked?.getAttribute('aria-posinset')

			const before = tracked?.getBoundingClientRect().top ?? 0

			await scrollTo(region, region.scrollTop + step)

			const after = container
				.querySelector<HTMLElement>(`[data-slot="list-item"][aria-posinset="${place}"]`)
				?.getBoundingClientRect().top

			expect(after).toBeDefined()

			expect(before - (after ?? 0)).toBeCloseTo(step, 0)
		}
	})

	it('shows the last row at the foot of the region at the end', async () => {
		const { container, region } = await renderFrame()

		// The case scrolls to the end until the offset holds, so a late measure of
		// the region or of a row cannot leave it short of the end.
		await waitFor(async () => {
			const before = region.scrollTop

			await scrollTo(region, region.scrollHeight)

			expect(region.scrollTop).toBe(before)
		})

		await waitFor(() => {
			const last = getRows(container).at(-1)

			expect(last).toHaveAttribute('aria-posinset', String(COUNT))

			const foot =
				region.getBoundingClientRect().bottom -
				Number.parseFloat(getComputedStyle(region).paddingBottom)

			expect(Math.abs((last?.getBoundingClientRect().bottom ?? 0) - foot)).toBeLessThanOrEqual(1)
		})
	})

	it('lets Tab walk past the rows it first rendered', async () => {
		const { container } = await renderFrame()

		const initial = getRows(container).length

		getRows(container)[0]?.querySelector<HTMLElement>('a')?.focus()

		for (let step = 0; step < initial + 5; step++) {
			await userEvent.keyboard('{Tab}')

			await frames()
		}

		const focused = document.activeElement?.closest('[data-slot="list-item"]')

		expect(focused).toHaveAttribute('aria-posinset', String(initial + 6))
	})

	it('keeps the row that holds the focus when a scroll moves it out of view', async () => {
		const { container, region } = await renderFrame()

		const link = present(container.querySelector<HTMLElement>('a[href="#row-2"]'), 'the link')

		link.focus()

		await scrollTo(region, region.scrollHeight / 2)

		expect(getRows(container)[0]).toBe(link.closest('[data-slot="list-item"]'))

		expect(document.activeElement).toBe(link)

		// The window adds the height of the rows that do not render after the kept
		// row, so the rows of the window are in view at their own places.
		const box = region.getBoundingClientRect()

		const top = getRows(container).find((row) => row.getBoundingClientRect().bottom > box.top)

		const place = Number(top?.getAttribute('aria-posinset'))

		const pitch =
			present(getRows(container)[2], 'a row').getBoundingClientRect().top -
			present(getRows(container)[1], 'a row').getBoundingClientRect().top

		expect(place).toBeGreaterThan(3)

		// The scroll offset counts the content above the list, then a pitch for each
		// row above the row at the top edge.
		expect(Math.floor((region.scrollTop - 120) / pitch) + 1).toBe(place)
	})

	it('tabs from the focused row out of view to the next row of the list', async () => {
		const { container, region } = await renderFrame()

		present(container.querySelector<HTMLElement>('a[href="#row-2"]'), 'the link').focus()

		await scrollTo(region, region.scrollHeight / 2)

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(container.querySelector('a[href="#row-3"]'))

		await userEvent.keyboard('{Shift>}{Tab}{/Shift}')

		expect(document.activeElement).toBe(container.querySelector('a[href="#row-2"]'))
	})

	it('brings the focused row out of view into view on Option+Tab', async () => {
		const { container, region } = await renderFrame()

		const link = present(container.querySelector<HTMLElement>('a[href="#row-2"]'), 'the link')

		link.focus()

		await scrollTo(region, region.scrollHeight / 2)

		// Safari on macOS moves to links with Option+Tab, so the key must render the
		// rows around the focused row as Tab does.
		link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', altKey: true, bubbles: true }))

		expect(container.querySelector('a[href="#row-3"]')).not.toBeNull()
	})

	it('shift-tabs from the focused row out of view to the row before it', async () => {
		const { container, region } = await renderFrame()

		await scrollTo(region, region.scrollHeight)

		const link = await waitFor(() =>
			present(container.querySelector<HTMLElement>('a[href="#row-190"]'), 'the link'),
		)

		link.focus()

		await scrollTo(region, 0)

		await userEvent.keyboard('{Shift>}{Tab}{/Shift}')

		expect(document.activeElement).toBe(container.querySelector('a[href="#row-189"]'))
	})

	it('keeps the row that holds the focus when the list starts to window', async () => {
		const grown = (count: number) => (
			<DrawerBody style={{ height: 300, width: 360 }}>
				<List items={items.slice(0, count)} getKey={(item: Item) => item.id}>
					{(item) => <ListItem href={`#${item.id}`}>{item.label}</ListItem>}
				</List>
			</DrawerBody>
		)

		const { container, rerender } = renderUI(grown(100))

		const link = present(container.querySelector<HTMLElement>('a[href="#row-50"]'), 'the link')

		link.focus()

		rerender(grown(101))

		await frames()

		expect(getRows(container).length).toBeLessThan(60)

		expect(link.isConnected).toBe(true)

		expect(document.activeElement).toBe(link)
	})

	it('measures again when a box above the parent of the list grows', async () => {
		// The parent of the list keeps its size. Only the outer box, an ancestor
		// above the parent, grows, as a drawer body holds a section above it.
		const { container } = renderUI(
			<DrawerBody style={{ height: 300, width: 360 }}>
				<div style={{ display: 'flex', flexDirection: 'column' }}>
					<div data-testid="sibling" style={{ height: 120 }}>
						Content above
					</div>

					<div>
						<h2>Heading</h2>

						<Rows />
					</div>
				</div>
			</DrawerBody>,
		)

		const region = getRegion(container)

		const sibling = present(
			container.querySelector<HTMLElement>('[data-testid="sibling"]'),
			'the sibling',
		)

		await waitFor(() => expect(getRows(container).length).toBeGreaterThan(0))

		sibling.style.height = '3120px'

		await frames()

		const list = getSlot(container, 'list')

		const listTop =
			list.getBoundingClientRect().top - region.getBoundingClientRect().top + region.scrollTop

		await scrollTo(region, listTop + 600)

		await waitFor(() => {
			const box = region.getBoundingClientRect()

			const middle = box.top + box.height / 2

			const inView = getRows(container).find((row) => {
				const rect = row.getBoundingClientRect()

				return rect.top <= middle && rect.bottom >= middle
			})

			expect(inView).toBeDefined()
		})
	})

	it('goes from its first rows to its window in one step in a scroller that grows to a cap', async () => {
		// Rows of one line, much shorter than the first guess of the window, in a
		// scroller that only a maximum height bounds, as the body of a sheet holds a
		// log of short lines. The first rows do not fill the cap.
		const lines = Array.from({ length: COUNT }, (_, index) => ({ id: `line-${index}` }))

		// The count of drawn rows at each commit, with no repeat.
		const counts: number[] = []

		const record = () => {
			const count = document.querySelectorAll('[data-slot="list-item"]').length

			if (counts.at(-1) !== count) counts.push(count)
		}

		const { container } = renderUI(
			<Profiler id="list" onRender={record}>
				<DrawerBody style={{ maxHeight: 900, width: 360 }}>
					<List
						items={lines}
						getKey={(line) => line.id}
						variant="plain"
						className="[--list-row-content-height:1.5rem]"
					>
						{(line) => <ListItem>{line.id}</ListItem>}
					</List>
				</DrawerBody>
			</Profiler>,
		)

		await frames()

		const region = getRegion(container)

		expect(region.clientHeight).toBe(900)

		const last = present(getRows(container).at(-1), 'the last row')

		expect(last.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(
			region.getBoundingClientRect().bottom,
		)

		// The first rows, then the window. A window that measured the scroller
		// before it grew to its cap, or that kept the guess for the rows, would
		// move again later.
		expect(counts).toHaveLength(2)
	})

	it('places the window by the height of a row at the top of the scroller', async () => {
		// The list starts at the top of the scroller, with no gap between its rows,
		// so only the row height changes when the list reads it.
		const { container } = renderUI(
			<DrawerBody style={{ height: 300, width: 360, padding: 0 }}>
				<List items={items} getKey={(item) => item.id} variant="plain">
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			</DrawerBody>,
		)

		await waitFor(() => expect(getRows(container).length).toBeGreaterThan(0))

		const region = getRegion(container)

		const row = present(getRows(container)[0], 'the first row').getBoundingClientRect().height

		await scrollTo(region, row * 150)

		await waitFor(() => {
			const top = region.getBoundingClientRect().top

			const inView = getRows(container).find((rendered) => {
				const rect = rendered.getBoundingClientRect()

				return rect.top <= top + 1 && rect.bottom > top + 1
			})

			expect(inView).toHaveAttribute('aria-posinset', '151')
		})
	})

	it('windows over a box in the region that scrolls on its own', async () => {
		const { container } = renderUI(
			<DrawerBody style={{ height: 600, width: 360 }}>
				<div data-testid="box" style={{ maxHeight: 300, overflowY: 'auto' }}>
					<Rows />
				</div>
			</DrawerBody>,
		)

		await waitFor(() => expect(getRows(container).length).toBeGreaterThan(0))

		const box = present(container.querySelector<HTMLElement>('[data-testid="box"]'), 'the box')

		const row = present(getRows(container)[0], 'the first row').getBoundingClientRect().height

		await scrollTo(box, row * 150)

		await waitFor(() => {
			const middle = box.getBoundingClientRect().top + 150

			const inView = getRows(container).find((rendered) => {
				const rect = rendered.getBoundingClientRect()

				return rect.top <= middle && rect.bottom >= middle
			})

			expect(inView).toBeDefined()
		})
	})

	it('renders every row where no scroll region holds it', async () => {
		const { container } = renderUI(
			<div style={{ height: 300, overflowY: 'auto' }}>
				<Rows />
			</div>,
		)

		await waitFor(() => expect(getRows(container)).toHaveLength(COUNT))
	})
})
