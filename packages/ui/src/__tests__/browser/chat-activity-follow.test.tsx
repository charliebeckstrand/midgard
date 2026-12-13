import { describe, expect, it } from 'vitest'
import { DrawerBody } from '../../components/drawer'
import type { ChatActivityEvent } from '../../modules/chat'
import { ChatActivity } from '../../modules/chat'
import { frames, getSlot, present, renderUI, waitFor } from '../helpers'

/**
 * A live ChatActivity in a scroll region, in a real browser: the region
 * follows the newest event while the reader is at its end. jsdom lays nothing
 * out, so it has no end to follow.
 */

const makeEvents = (count: number): ChatActivityEvent[] =>
	Array.from({ length: count }, (_, index) => ({
		id: `e${index}`,
		actor: 'Builder',
		text: `did step ${index}`,
	}))

const getRegion = (container: HTMLElement) =>
	present(container.querySelector<HTMLElement>('[data-scroll-region]'), 'the scroll region')

const fromEnd = (region: HTMLElement) =>
	region.scrollHeight - region.clientHeight - region.scrollTop

function frame(events: ChatActivityEvent[]) {
	return (
		<DrawerBody style={{ height: 300, width: 360 }}>
			<p style={{ height: 200 }}>The plan of the run.</p>
			<ChatActivity title="A live run" events={events} />
		</DrawerBody>
	)
}

/** Scrolls the region as the reader does: a wheel toward the start, then the scroll. */
async function readUp(region: HTMLElement, top: number) {
	region.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }))

	region.scrollTop = top

	await frames()
}

describe.each([
	['a short log', 20],
	['a windowed log', 150],
])('%s in a scroll region', (_, count) => {
	it('does not move a region that the reader opened at its start', async () => {
		const { container, rerender } = renderUI(frame(makeEvents(count)))

		const region = getRegion(container)

		await frames()

		rerender(frame(makeEvents(count + 1)))

		await frames()

		expect(region.scrollTop).toBe(0)
	})

	it('does not move the region for a history that loads after the mount', async () => {
		const { container, rerender } = renderUI(frame([]))

		const region = getRegion(container)

		await frames()

		rerender(frame(makeEvents(count)))

		await frames()

		expect(region.scrollTop).toBe(0)
	})

	it('follows each new event while the reader is at the end', async () => {
		const { container, rerender } = renderUI(frame(makeEvents(count)))

		const region = getRegion(container)

		await waitFor(async () => {
			region.scrollTop = region.scrollHeight

			await frames()

			expect(fromEnd(region)).toBeLessThanOrEqual(1)
		})

		for (const more of [1, 2, 3]) {
			rerender(frame(makeEvents(count + more)))

			await waitFor(() => expect(fromEnd(region)).toBeLessThanOrEqual(1))
		}

		expect(container).toHaveTextContent(`did step ${count + 2}`)
	})

	/** Pins the region at its end, starts a glide to a new event, runs `during`, and grows the newest row. */
	async function growDuringGlide(during: (region: HTMLElement, container: HTMLElement) => void) {
		const { container, rerender } = renderUI(frame(makeEvents(count)))

		const region = getRegion(container)

		await waitFor(async () => {
			region.scrollTop = region.scrollHeight

			await frames()

			expect(fromEnd(region)).toBeLessThanOrEqual(1)
		})

		const next = makeEvents(count + 1)

		rerender(frame(next))

		await frames()

		during(region, container)

		// The glide runs. The newest row gets a quote of several lines.
		rerender(
			frame([
				...next.slice(0, -1),
				{ ...(next.at(-1) as ChatActivityEvent), quote: { text: 'A long note. '.repeat(30) } },
			]),
		)

		return region
	}

	it('follows the end when the newest row grows during the glide', async () => {
		const region = await growDuringGlide(() => {})

		await waitFor(() => expect(fromEnd(region)).toBeLessThanOrEqual(1))
	})

	it('follows the end through a press on a row during the glide, which is not a scroll', async () => {
		const region = await growDuringGlide((_, container) => {
			getSlot(container, 'chat-activity-item').dispatchEvent(
				new PointerEvent('pointerdown', { bubbles: true }),
			)
		})

		await waitFor(() => expect(fromEnd(region)).toBeLessThanOrEqual(1))
	})

	it('leaves the end to the reader after a wheel toward the start during the glide', async () => {
		const region = await growDuringGlide((scroller) => {
			scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }))
		})

		await frames(30)

		expect(fromEnd(region)).toBeGreaterThan(1)
	})

	it('stops when the reader scrolls toward the start, and follows again at the end', async () => {
		const { container, rerender } = renderUI(frame(makeEvents(count)))

		const region = getRegion(container)

		await waitFor(async () => {
			region.scrollTop = region.scrollHeight

			await frames()

			expect(fromEnd(region)).toBeLessThanOrEqual(1)
		})

		await readUp(region, region.scrollTop - 150)

		const top = region.scrollTop

		rerender(frame(makeEvents(count + 1)))

		await frames()

		expect(region.scrollTop).toBe(top)

		await waitFor(async () => {
			region.scrollTop = region.scrollHeight

			await frames()

			expect(fromEnd(region)).toBeLessThanOrEqual(1)
		})

		rerender(frame(makeEvents(count + 2)))

		await waitFor(() => expect(fromEnd(region)).toBeLessThanOrEqual(1))
	})
})
