import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { DrawerBody } from '../../components/drawer'
import type { ChatActivityEvent } from '../../modules/chat'
import { ChatActivity } from '../../modules/chat'
import { act, frames, present, renderUI, waitFor } from '../helpers'

/**
 * The window of a long ChatActivity in a scroll region, in a real browser.
 *
 * The log windows its items over the scroller of its scroll region. Each item
 * measures its height, because a line can wrap and a row can hold a quote.
 * jsdom lays nothing out, so its window never holds an item.
 */

const COUNT = 300

/** Phases of 40 events, a branch in each phase, and a quote on each tenth event. */
const events: ChatActivityEvent[] = Array.from({ length: COUNT }, (_, index) => ({
	id: `e${index}`,
	actor: 'Builder',
	text: `did step ${index}`,
	phase: `Phase ${Math.floor(index / 40)}`,
	lane: index % 40 === 5 ? 1 : 0,
	...(index % 10 === 3
		? { quote: { text: 'A note that wraps onto a second line in a narrow log.' } }
		: {}),
	...(index === 1 ? { detail: 'The output of step 1.' } : {}),
}))

const getRegion = (container: HTMLElement) =>
	present(container.querySelector<HTMLElement>('[data-scroll-region]'), 'the scroll region')

const getRows = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLElement>('[data-slot="chat-activity-item"]'))

/** Renders the log in a drawer body, and waits for its first row. */
async function renderFrame() {
	const { container } = renderUI(
		<DrawerBody style={{ height: 400, width: 360 }}>
			<ChatActivity title="A long run" events={events} />
		</DrawerBody>,
	)

	await waitFor(() => expect(getRows(container).length).toBeGreaterThan(0))

	return { container, region: getRegion(container) }
}

/** Scrolls the region to `top` and waits for the window to follow. */
async function scrollTo(region: HTMLElement, top: number) {
	region.scrollTop = top

	region.dispatchEvent(new Event('scroll'))

	await frames()
}

describe('a long chat activity', () => {
	it('renders a window from the first row', async () => {
		const { container } = await renderFrame()

		const rows = getRows(container)

		expect(rows.length).toBeLessThan(60)

		expect(rows[0]).toHaveTextContent('did step 0')

		expect(rows[0]).toHaveAttribute('aria-posinset', '1')

		expect(rows[0]).toHaveAttribute('aria-setsize', '40')
	})

	it('shows the last row at the foot of the region at the end, under the name of its phase', async () => {
		const { container, region } = await renderFrame()

		// The case scrolls to the end until the offset holds, so a late measure of
		// an item cannot leave it short of the end.
		await waitFor(async () => {
			const before = region.scrollTop

			await scrollTo(region, region.scrollHeight)

			expect(region.scrollTop).toBe(before)
		})

		const last = present(getRows(container).at(-1), 'the last row')

		expect(last).toHaveTextContent(`did step ${COUNT - 1}`)

		expect(last).toHaveAttribute('aria-posinset', '20')

		expect(last.getBoundingClientRect().bottom).toBeCloseTo(
			region.getBoundingClientRect().bottom -
				region.clientTop -
				Number.parseFloat(getComputedStyle(region).paddingBottom),
			0,
		)

		expect(last.closest('ol')).toHaveAccessibleName('Phase 7')
	})

	it('keeps the rows in view still when it scrolls', async () => {
		const { container, region } = await renderFrame()

		const step = 53

		for (let at = 0; at < 40; at++) {
			const box = region.getBoundingClientRect()

			const tracked = getRows(container).find(
				(row) => row.getBoundingClientRect().top >= box.top + step,
			)

			const name = tracked?.textContent ?? ''

			const before = tracked?.getBoundingClientRect().top ?? 0

			await scrollTo(region, region.scrollTop + step)

			const after = getRows(container)
				.find((row) => row.textContent === name)
				?.getBoundingClientRect().top

			expect(after).toBeDefined()

			expect(before - (after ?? 0)).toBeCloseTo(step, 0)
		}
	})

	it('keeps the row that holds the focus when a scroll moves it out of view', async () => {
		const linked = events.map((event, index) =>
			index === 2
				? {
						...event,
						text: [
							'opened ',
							{ kind: 'ref' as const, icon: 'file' as const, label: 'alerts.ts', href: '#alerts' },
						],
					}
				: event,
		)

		const { container } = renderUI(
			<DrawerBody style={{ height: 400, width: 360 }}>
				<ChatActivity events={linked} />
			</DrawerBody>,
		)

		const region = getRegion(container)

		const link = await waitFor(() =>
			present(container.querySelector('a[href="#alerts"]'), 'the link'),
		)

		link.focus()

		await scrollTo(region, region.scrollHeight / 2)

		expect(getRows(container)[0]).not.toHaveTextContent('did step 0')

		expect(document.activeElement).toBe(link)

		expect(link.isConnected).toBe(true)

		// The window adds the height of the rows that do not render after the kept
		// row, so the rows of the window are in view.
		const box = region.getBoundingClientRect()

		const inView = getRows(container).filter((row) => {
			const rect = row.getBoundingClientRect()

			return rect.bottom > box.top && rect.top < box.bottom
		})

		expect(inView.length).toBeGreaterThan(0)

		expect(inView).not.toContain(present(link.closest('li'), 'the kept row'))
	})

	it('tabs from the focused row out of view to the next row of the log', async () => {
		const ref = (label: string) => [
			'opened ',
			{ kind: 'ref' as const, icon: 'file' as const, label, href: `#${label}` },
		]

		const linked = events.map((event, index) =>
			index === 2 || index === 3 ? { ...event, text: ref(`step-${index}`) } : event,
		)

		const { container } = renderUI(
			<DrawerBody style={{ height: 400, width: 360 }}>
				<ChatActivity events={linked} />
			</DrawerBody>,
		)

		const region = getRegion(container)

		const link = await waitFor(() =>
			present(container.querySelector<HTMLElement>('a[href="#step-2"]'), 'the link'),
		)

		link.focus()

		await scrollTo(region, region.scrollHeight / 2)

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(container.querySelector('a[href="#step-3"]'))
	})

	it('holds the row in view still when the log grows past 100 events', async () => {
		let append: () => void = () => {}

		function Growing() {
			const [count, setCount] = useState(100)

			append = () => setCount((prev) => prev + 1)

			return (
				<DrawerBody style={{ height: 400, width: 360 }}>
					<ChatActivity events={events.slice(0, count)} />
				</DrawerBody>
			)
		}

		const { container } = renderUI(<Growing />)

		const region = getRegion(container)

		await waitFor(() => expect(getRows(container)).toHaveLength(100))

		await scrollTo(region, 1600)

		const box = region.getBoundingClientRect()

		const tracked = present(
			getRows(container).find((row) => row.getBoundingClientRect().top >= box.top),
			'a row in view',
		)

		const name = tracked.textContent

		const before = tracked.getBoundingClientRect().top

		act(() => append())

		await frames()

		expect(getRows(container).length).toBeLessThan(101)

		const after = getRows(container).find((row) => row.textContent === name)

		expect(after?.getBoundingClientRect().top).toBeCloseTo(before, 0)
	})

	it('keeps a detail open when the window drops its row and draws it again', async () => {
		const { container, region } = await renderFrame()

		const trigger = () =>
			present(
				container.querySelector<HTMLElement>('[data-index="2"] button[aria-expanded]'),
				'the Details button of step 1',
			)

		trigger().click()

		await waitFor(() => expect(container).toHaveTextContent('The output of step 1.'))

		await scrollTo(region, region.scrollHeight / 2)

		await waitFor(() => expect(container).not.toHaveTextContent('did step 1 '))

		await scrollTo(region, 0)

		await waitFor(() => expect(trigger()).toBeExpanded())

		expect(container).toHaveTextContent('The output of step 1.')
	})

	it('draws the next phase under the name of a group that the reader collapses', async () => {
		const { container, region } = await renderFrame()

		const height = region.scrollHeight

		present(
			container.querySelector<HTMLElement>('[data-index="0"] button[aria-expanded]'),
			'the name of Phase 0',
		).click()

		// The name of Phase 1 and its first row take the items after the name of
		// Phase 0, with no room for the rows that left.
		const next = await waitFor(() => {
			const row = present(
				container.querySelector<HTMLElement>('[data-index="2"]'),
				'the first row of Phase 1',
			)

			expect(row).toHaveTextContent('did step 40')

			return row
		})

		const name = present(
			container.querySelector<HTMLElement>('[data-index="1"]'),
			'the name of Phase 1',
		)

		expect(next.getBoundingClientRect().top).toBeCloseTo(name.getBoundingClientRect().bottom, 0)

		expect(region.scrollHeight).toBeLessThan(height)
	})
})
