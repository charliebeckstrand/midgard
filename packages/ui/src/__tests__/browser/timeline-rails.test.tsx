import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Timeline, TimelineItem, TimelineTitle } from '../../components/timeline'
import { getSlot, present, renderUI, screen } from '../helpers'

/**
 * The connector rails of a Timeline. Each rail goes from the marker to the edge of its item, so the
 * rails of two items meet. jsdom has no layout and no `::before`, so only a real browser reads them.
 */
describe('Timeline rails (real browser)', () => {
	/** The computed `display` of the rail into and the rail out of the marker of `item`. */
	function rails(item: Element) {
		const marker = present(item.querySelector(':scope > [data-slot=timeline-marker]'), 'marker')

		return {
			before: getComputedStyle(marker, '::before').display,
			after: getComputedStyle(marker, '::after').display,
		}
	}

	const items = (list: Element) => [...list.querySelectorAll(':scope > [data-slot=timeline-item]')]

	it('keeps the rails of a timeline inside the only item of another timeline', () => {
		const { container } = renderUI(
			<Timeline>
				<TimelineItem>
					<TimelineTitle>Outer</TimelineTitle>
					<Timeline aria-label="Inner" className="col-start-2">
						<TimelineItem>
							<TimelineTitle>First</TimelineTitle>
						</TimelineItem>
						<TimelineItem>
							<TimelineTitle>Middle</TimelineTitle>
						</TimelineItem>
						<TimelineItem>
							<TimelineTitle>Last</TimelineTitle>
						</TimelineItem>
					</Timeline>
				</TimelineItem>
			</Timeline>,
		)

		expect(items(getSlot(container, 'timeline')).map(rails)).toEqual([
			{ before: 'none', after: 'none' },
		])

		expect(items(screen.getByRole('list', { name: 'Inner' })).map(rails)).toEqual([
			{ before: 'none', after: 'block' },
			{ before: 'block', after: 'block' },
			{ before: 'block', after: 'none' },
		])
	})

	/** A timeline of two items, the first with `content` larger than the screen. */
	const long = (orientation: 'vertical' | 'horizontal', content: ReactNode) =>
		renderUI(
			<Timeline orientation={orientation}>
				<TimelineItem className="shrink-0">
					<TimelineTitle>Long</TimelineTitle>
					{content}
				</TimelineItem>
				<TimelineItem>
					<TimelineTitle>Next</TimelineTitle>
				</TimelineItem>
			</Timeline>,
		).container

	it.each([
		['vertical', 'height', <div key="tall" className="col-start-2 h-[300vh]" />],
		['horizontal', 'width', <div key="wide" className="order-2 w-[300vw]" />],
	] as const)(
		'reaches the end of a %s item larger than the screen',
		(orientation, size, content) => {
			const container = long(orientation, content)

			const item = present(items(getSlot(container, 'timeline'))[0], 'item')

			const marker = present(item.querySelector('[data-slot=timeline-marker]'), 'marker')

			const rail = Number.parseFloat(getComputedStyle(marker, '::after')[size])

			const end = orientation === 'vertical' ? 'bottom' : 'right'

			expect(rail).toBeGreaterThanOrEqual(
				item.getBoundingClientRect()[end] - marker.getBoundingClientRect()[end],
			)
		},
	)

	it('starts the rail into a horizontal item at the edge of the item', () => {
		const container = long('horizontal', null)

		const item = present(items(getSlot(container, 'timeline'))[1], 'item')

		const marker = present(item.querySelector('[data-slot=timeline-marker]'), 'marker')

		const inset = marker.getBoundingClientRect().left - item.getBoundingClientRect().left

		expect(inset).toBeGreaterThan(2)

		expect(Number.parseFloat(getComputedStyle(marker, '::before').width)).toBeGreaterThanOrEqual(
			inset,
		)
	})
})
