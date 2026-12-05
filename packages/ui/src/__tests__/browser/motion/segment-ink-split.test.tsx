import { StrictMode } from 'react'
import { describe, expect, it } from 'vitest'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** The copies of the labels that a travel splits. */
function copies(): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>('[data-slot="mark-ink"]'))
}

/** The mark of the page, or `null` while no mark shows. */
function mark(): HTMLElement | null {
	return document.querySelector<HTMLElement>('[data-slot="mark"]')
}

/** The box of the hole of a clip path that `roundedPath` wrote, in the space of its element. */
function holeBox(clipPath: string): { left: number; top: number; right: number; bottom: number } {
	// The hole is the last subpath. Its numbers are, in order: the start point,
	// the top edge, the top end corner, the end edge, the bottom end corner, the
	// bottom edge, and the bottom start corner.
	const path = clipPath.slice(clipPath.lastIndexOf('M'))

	const numbers = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)

	return {
		top: numbers[1] ?? Number.NaN,
		right: numbers[8] ?? Number.NaN,
		bottom: numbers[17] ?? Number.NaN,
		left: numbers[24] ?? Number.NaN,
	}
}

/** A Segment of three views, the second with the label `reports`. */
function Views({ reports = 'Reports' }: { reports?: string }) {
	return (
		<Segment defaultValue="overview">
			<SegmentControl aria-label="View">
				<SegmentItem value="overview">Overview</SegmentItem>
				<SegmentItem value="analytics">Analytics</SegmentItem>
				<SegmentItem value="reports">{reports}</SegmentItem>
			</SegmentControl>
		</Segment>
	)
}

/**
 * Real-Motion check of the ink of a Segment item while the mark travels. The
 * ink of each label that the mark crosses changes at the edge of the mark, in
 * the frame of the mark. `mark-split.test.tsx` holds the pixels of the split.
 */
describe('Segment item ink in a travel (real Motion)', () => {
	it('clips each label to the box of the mark in each frame, and rests in the selected ink', async () => {
		renderUI(<Views />)

		const overview = screen.getByRole('radio', { name: 'Overview' })

		const analytics = screen.getByRole('radio', { name: 'Analytics' })

		const reports = screen.getByRole('radio', { name: 'Reports' })

		const selected = getComputedStyle(overview).color

		const resting = getComputedStyle(reports).color

		expect(resting).not.toBe(selected)

		await nextPaint()

		let frames = 0

		await sampleMotionFrames(
			() => {
				const marker = mark()

				const split = copies()

				if (marker === null || marker.style.transform === '') return split.length

				const painted = marker.getBoundingClientRect()

				// Each label from Overview to Reports splits: two copies of each.
				expect(split).toHaveLength(6)

				for (const label of [overview, analytics, reports]) {
					const rest = label.nextElementSibling as HTMLElement

					const inside = rest.nextElementSibling as HTMLElement

					const box = inside.getBoundingClientRect()

					const hole = holeBox(inside.style.clipPath)

					expect(hole.left).toBeCloseTo(painted.left - box.left, 0)

					expect(hole.right).toBeCloseTo(painted.right - box.left, 0)

					expect(hole.top).toBeCloseTo(painted.top - box.top, 0)

					expect(hole.bottom).toBeCloseTo(painted.bottom - box.top, 0)

					// The copy of the ink at rest shows only outside the same box.
					expect(holeBox(rest.style.clipPath)).toEqual(hole)

					expect(getComputedStyle(inside).color).toBe(selected)

					expect(getComputedStyle(rest).color).toBe(resting)
				}

				frames += 1

				return split.length
			},
			(count) => frames > 1 && count === 0,
			{ during: async () => reports.click() },
		)

		expect(getComputedStyle(reports).color).toBe(selected)

		expect(getComputedStyle(overview).color).toBe(resting)

		expect(reports.style.opacity).toBe('')
	})

	it('splits each label of the route under StrictMode', async () => {
		// StrictMode attaches the ref of the new mark again, so its travel starts
		// again from the box that it painted, with the new item as its own. The
		// split still holds each label of the route: two copies of each.
		renderUI(
			<StrictMode>
				<Views />
			</StrictMode>,
		)

		await nextPaint()

		const counts = await sampleMotionFrames(
			() => copies().length,
			(count) => count > 0,
			{ during: async () => screen.getByRole('radio', { name: 'Reports' }).click() },
		)

		expect(counts).toBe(6)
	})

	it('copies a label again when React changes it mid-travel', async () => {
		const { rerender } = renderUI(<Views />)

		await nextPaint()

		let changed = false

		const texts = await sampleMotionFrames(
			() => {
				const split = copies()

				if (!changed && split.length > 0) {
					changed = true

					rerender(<Views reports="Reports (3)" />)
				}

				return split.map((copy) => copy.textContent)
			},
			(read) => changed && read.includes('Reports (3)'),
			{ during: async () => screen.getByRole('radio', { name: 'Reports' }).click() },
		)

		// The copy follows the label, and the old text shows nowhere.
		expect(texts).not.toContain('Reports')

		await sampleMotionFrames(
			() => copies().length,
			(count) => count === 0,
		)

		expect(screen.getByRole('radio', { name: 'Reports (3)' })).toBeChecked()

		expect(screen.getAllByText('Reports (3)')).toHaveLength(1)
	})
})
