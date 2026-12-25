import { Package } from 'lucide-react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Avatar } from '../../../components/avatar'
import { Icon } from '../../../components/icon'
import {
	Timeline,
	TimelineItem,
	TimelineSkeleton,
	TimelineTitle,
} from '../../../components/timeline'
import type { TimelineOrientation } from '../../../components/timeline/context'
import { DensityProvider, densityLevels } from '../../../providers/density'
import { getSlot, present, renderUI, screen } from '../../helpers'

/**
 * The `marker` of a Timeline row is a 28px disc, twice the size of a dot. When one row
 * has a disc, each dot of the list keeps the space of a disc, so the titles start on one line.
 */

const levels = densityLevels.map(({ value }) => value)

const items = (list: Element) => [...list.querySelectorAll(':scope > [data-slot=timeline-item]')]

/** The boxes of the marker and of the title of `item`, from the corner of the item. */
function read(item: Element | undefined) {
	const row = present(item, 'item')

	const origin = row.getBoundingClientRect()

	const measure = (slot: string) => {
		const box = present(
			row.querySelector(`:scope > [data-slot=${slot}]`),
			slot,
		).getBoundingClientRect()

		return {
			start: box.left - origin.left,
			top: box.top - origin.top,
			bottom: box.bottom - origin.top,
			size: box.width,
			centerX: box.left - origin.left + box.width / 2,
			centerY: box.top - origin.top + box.height / 2,
		}
	}

	return { marker: measure('timeline-marker'), title: measure('timeline-title') }
}

function rows(density: (typeof levels)[number], orientation: TimelineOrientation) {
	const { container } = renderUI(
		<DensityProvider density={density}>
			<Timeline orientation={orientation}>
				<TimelineItem marker={<Icon icon={Package} />}>
					<TimelineTitle>Packed</TimelineTitle>
				</TimelineItem>
				<TimelineItem status="active">
					<TimelineTitle>Shipped</TimelineTitle>
				</TimelineItem>
				<TimelineItem marker={<Avatar initials="WC" />}>
					<TimelineTitle>Delivered</TimelineTitle>
				</TimelineItem>
			</Timeline>
		</DensityProvider>,
	)

	const [icon, dot, avatar] = items(getSlot(container, 'timeline'))

	return { container, icon: read(icon), dot: read(dot), avatar: read(avatar) }
}

describe('Timeline marker', () => {
	it.each(levels)('lines up the rows of a vertical list at a %s provider', (density) => {
		const { icon, dot, avatar } = rows(density, 'vertical')

		expect([icon.marker.size, dot.marker.size, avatar.marker.size]).toEqual([28, 14, 28])

		for (const row of [dot, avatar]) {
			expect(row.title.start).toBe(icon.title.start)

			expect(row.marker.centerX).toBe(icon.marker.centerX)
		}

		for (const row of [icon, dot, avatar]) expect(row.title.centerY).toBe(row.marker.centerY)
	})

	it.each(levels)('lines up the rows of a horizontal list at a %s provider', (density) => {
		const { icon, dot, avatar } = rows(density, 'horizontal')

		for (const row of [dot, avatar]) {
			expect(row.title.top).toBe(icon.title.top)

			expect(row.marker.centerY).toBe(icon.marker.centerY)

			expect(row.marker.start).toBe(row.title.start)
		}

		renderUI(
			<DensityProvider density={density}>
				<Timeline orientation="horizontal" aria-label="Dots">
					<TimelineItem>
						<TimelineTitle>Packed</TimelineTitle>
					</TimelineItem>
				</Timeline>
			</DensityProvider>,
		)

		const plain = read(items(screen.getByRole('list', { name: 'Dots' }))[0])

		// The title keeps its distance from the marker when the marker is a disc.
		expect(icon.title.top - icon.marker.bottom).toBe(plain.title.top - plain.marker.bottom)
	})

	it.each(levels)('fills the disc with an avatar at a %s provider', (density) => {
		const { container } = rows(density, 'vertical')

		const avatar = getSlot(container, 'avatar')

		const box = avatar.getBoundingClientRect()

		const disc = present(avatar.closest('[data-disc]'), 'disc').getBoundingClientRect()

		expect([box.left, box.top, box.width, box.height]).toEqual([
			disc.left,
			disc.top,
			disc.width,
			disc.height,
		])
	})

	it.each(['solid', 'outline'] as const)('paints no %s disc behind an avatar', (variant) => {
		const paint = (marker: ReactNode, name: string) => {
			renderUI(
				<Timeline variant={variant} aria-label={name}>
					<TimelineItem marker={marker} />
				</Timeline>,
			)

			const disc = present(
				screen.getByRole('list', { name }).querySelector('[data-disc] > *'),
				'disc',
			)

			const { backgroundColor, borderTopWidth } = getComputedStyle(disc)

			return { backgroundColor, borderTopWidth }
		}

		const clear = { backgroundColor: 'rgba(0, 0, 0, 0)', borderTopWidth: '0px' }

		expect(paint(<Avatar initials="WC" />, 'Avatar')).toEqual(clear)

		expect(paint(<Icon icon={Package} />, 'Icon')).not.toEqual(clear)
	})

	it('paints no disc behind an icon of a plain list, and keeps its space', () => {
		renderUI(
			<Timeline variant="plain" aria-label="Plain">
				<TimelineItem marker={<Icon icon={Package} />} />
			</Timeline>,
		)

		const disc = present(
			screen.getByRole('list', { name: 'Plain' }).querySelector('[data-disc] > *'),
			'disc',
		)

		const { backgroundColor, borderTopWidth, width } = getComputedStyle(disc)

		expect({ backgroundColor, borderTopWidth, width }).toEqual({
			backgroundColor: 'rgba(0, 0, 0, 0)',
			borderTopWidth: '0px',
			width: '28px',
		})
	})

	it.each(['vertical', 'horizontal'] as const)(
		'keeps the place of the dots of a %s list around a list with a disc',
		(orientation) => {
			const outer = (name: string, marker?: ReactNode) => {
				renderUI(
					<Timeline orientation={orientation} aria-label={name}>
						<TimelineItem>
							<TimelineTitle>Packed</TimelineTitle>
							<Timeline className="order-4 col-start-2">
								<TimelineItem marker={marker}>
									<TimelineTitle>Labeled</TimelineTitle>
								</TimelineItem>
							</Timeline>
						</TimelineItem>
					</Timeline>,
				)

				return read(items(screen.getByRole('list', { name }))[0])
			}

			expect(outer('Disc', <Icon icon={Package} />)).toEqual(outer('Dot'))
		},
	)

	it('keeps the dot column of a timeline inside a row with a disc', () => {
		renderUI(
			<Timeline aria-label="Outer">
				<TimelineItem marker={<Icon icon={Package} />}>
					<TimelineTitle>Packed</TimelineTitle>
					<Timeline aria-label="Inner" className="col-start-2">
						<TimelineItem>
							<TimelineTitle>Labeled</TimelineTitle>
						</TimelineItem>
					</Timeline>
				</TimelineItem>
			</Timeline>,
		)

		const [inner] = items(screen.getByRole('list', { name: 'Inner' }))

		expect(read(inner).marker.start).toBe(0)
	})

	it.each(['vertical', 'horizontal'] as const)(
		'puts the parts of a %s skeleton in the place of the real parts, also in a tall box',
		(orientation) => {
			const { container } = renderUI(
				<DensityProvider density="compact">
					<div className="grid h-60 grid-cols-2">
						<Timeline orientation={orientation}>
							<TimelineItem marker={<Icon icon={Package} />}>
								<TimelineTitle>Packed</TimelineTitle>
							</TimelineItem>
						</Timeline>
						<TimelineSkeleton marker items={1} orientation={orientation} />
					</div>
				</DensityProvider>,
			)

			/** The box of `part`, from the corner of its list. */
			const place = (part: Element | null) => {
				const el = present(part, 'part')

				const box = el.getBoundingClientRect()

				const list = present(el.closest('ol'), 'list').getBoundingClientRect()

				return { left: box.left - list.left, top: box.top - list.top, height: box.height }
			}

			const [skeletonMarker, skeletonTitle] = container.querySelectorAll('ol[aria-hidden] li > *')

			expect(place(skeletonMarker ?? null)).toEqual(place(getSlot(container, 'timeline-marker')))

			expect(place(skeletonTitle ?? null)).toEqual(place(getSlot(container, 'timeline-title')))
		},
	)
})
