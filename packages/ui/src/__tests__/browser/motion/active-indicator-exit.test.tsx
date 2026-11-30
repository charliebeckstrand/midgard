import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import {
	ActiveIndicator,
	ActiveIndicatorScope,
} from '../../../primitives/active-indicator/active-indicator'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame of the exit: the offset of the marker from its item, and its transform. */
type Sample = { top: number; y: number; transform: string }

/**
 * A panel in an `AnimatePresence` that holds a current item, as the drawer of
 * a sidebar. The close removes the panel, and in the same commit a box above
 * the panel grows. The panel thus moves while its exit starts, as the exit of
 * a drawer moves it before Motion measures in iOS Safari.
 */
function Panel() {
	const [open, setOpen] = useState(true)

	return (
		<div>
			<button type="button" onClick={() => setOpen(false)}>
				Close
			</button>
			<div style={{ height: open ? 0 : 200 }} />
			<AnimatePresence>
				{open && (
					<motion.div exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
						<ActiveIndicatorScope>
							<span data-testid="item" className="relative block h-10">
								<ActiveIndicator />
								Item
							</span>
						</ActiveIndicatorScope>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	)
}

/**
 * Real-Motion check of a marker under the exit of an `AnimatePresence`. The
 * other suites mock `motion/react`, and the mock moves nothing.
 *
 * Motion measures a layout node when its presence changes. A marker that took
 * part in the presence morphed from its box before the exit to its box after
 * the exit, and it slid across its item while the panel left. The marker must
 * stay on its item in each frame of the exit.
 */
describe('active indicator under an exit (real Motion)', () => {
	it('keeps the marker on its item while the panel exits', async () => {
		renderUI(<Panel />)

		// Motion completes the mount of the indicator in a microtask after the render.
		await nextPaint()

		const item = screen.getByTestId('item')

		const before = item.getBoundingClientRect().top

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const marker = item.querySelector<HTMLElement>('[data-slot="active-indicator"]')

				if (marker?.isConnected) {
					const top = item.getBoundingClientRect().top

					samples.push({
						top,
						y: marker.getBoundingClientRect().top - top,
						transform: marker.style.transform,
					})
				}

				return item.isConnected
			},
			(connected) => !connected,
			{ during: async () => screen.getByRole('button', { name: 'Close' }).click() },
		)

		expect(samples.length).toBeGreaterThan(0)

		// The panel moved down in the commit of the close.
		expect(Math.max(...samples.map(({ top }) => top)) - before).toBeGreaterThan(100)

		for (const { y, transform } of samples) {
			expect(y).toBeCloseTo(0, 0)

			expect(transform).not.toContain('translate')
		}
	})
})
