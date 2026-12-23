import { expect, it } from 'vitest'
import { Frame } from '../../docs/kit/example/example.tsx'
import { getSlot, present, renderUI } from '../helpers'
import { FRAME } from '../helpers/example-frame'
import { nextPaint } from '../helpers/frames'

// The frame of a docs example starts at `startWidth`, in place of the start
// width of its box. Rides the real browser because the widths come from the layout.
it('starts the frame at its start width, in the box that it names', async () => {
	const { container } = renderUI(
		<div style={{ width: 960 }}>
			<Frame {...FRAME} box="ratio" startWidth="40rem">
				<span>Instance</span>
			</Frame>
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
