import { describe, expect, it } from 'vitest'
import { ExampleFrame, FrameDefaults } from '../../docs/kit/example/example.tsx'
import type { ExampleMeta } from '../../docs/plugin/examples.ts'
import { getSlot, present, renderUI } from '../helpers'
import { nextPaint } from '../helpers/frames'

const META: ExampleMeta = {
	title: 'Basic',
	id: 'basic',
	files: ['basic.tsx'],
	code: () => new Promise(() => {}),
}

/**
 * The frame of a docs example starts at `startWidth`, and a `FrameDefaults` of
 * a tab keeps each option of the page that it does not set.
 *
 * Rides the real browser because the widths come from the layout.
 */
describe('ExampleFrame start width (real browser)', () => {
	it('starts the frame at the start width of a tab, in the box of the page', async () => {
		const { container } = renderUI(
			<div style={{ width: 960 }}>
				<FrameDefaults box="ratio">
					<FrameDefaults startWidth="40rem">
						<ExampleFrame meta={META}>
							<span>Instance</span>
						</ExampleFrame>
					</FrameDefaults>
				</FrameDefaults>
			</div>,
		)

		await nextPaint()

		const frame = present(getSlot(container, 'example-resize').parentElement, 'the example frame')

		expect(frame.getBoundingClientRect().width).toBe(640)

		// A `ratio` box fills the frame, and a `content` box is as wide as its
		// instance, and at least 24rem.
		expect(getSlot(container, 'example-instance').getBoundingClientRect().width).toBeGreaterThan(
			24 * 16,
		)
	})
})
