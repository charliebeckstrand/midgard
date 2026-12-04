import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleWindow } from '../helpers/sample'

/** The inline transform and the left edge of the mark, or `null` while no mark shows. */
function readMark(): { transform: string; left: number } | null {
	const mark = document.querySelector<HTMLElement>('[data-slot="mark"]')

	return mark && { transform: mark.style.transform, left: mark.getBoundingClientRect().left }
}

/**
 * Real-browser check of a `Mark` for a reader who asks for reduced motion. The
 * mark of the new item paints at its item in the first frame, with no travel,
 * and a press of the current item does not dip the mark.
 * `motion/mark-travel.test.tsx` holds the travel for full motion.
 */
describe('Mark under reduced motion (real browser)', () => {
	it('paints at the new item with no travel', async () => {
		renderUI(
			<Segment defaultValue="overview">
				<SegmentControl aria-label="View">
					<SegmentItem value="overview">Overview</SegmentItem>
					<SegmentItem value="county">By county</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		await nextPaint()

		const target = screen.getByRole('radio', { name: 'By county' })

		const frames = await sampleWindow(readMark, () => userEvent.click(target))

		const { left } = target.getBoundingClientRect()

		const painted = frames.filter((frame) => frame !== null)

		expect(painted.length).toBeGreaterThan(0)

		for (const frame of painted) expect(frame.transform).toBe('')

		// The last frame paints the mark at the new item.
		expect(Math.abs((painted.at(-1)?.left ?? 0) - left)).toBeLessThan(1)
	})

	it('takes no press dip', async () => {
		renderUI(
			<Segment defaultValue="overview">
				<SegmentControl aria-label="View">
					<SegmentItem value="overview">Overview</SegmentItem>
					<SegmentItem value="county">By county</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		await nextPaint()

		const current = screen.getByRole('radio', { name: 'Overview' })

		const frames = await sampleWindow(readMark, () => userEvent.click(current))

		expect(frames.map((frame) => frame?.transform ?? '').filter((value) => value !== '')).toEqual(
			[],
		)
	})
})
