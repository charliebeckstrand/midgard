import { describe, expect, it } from 'vitest'
import { ResizableGroup, ResizableHandle, ResizablePanel } from '../../components/resizable'
import { fireEvent, getSlot, renderUI, screen } from '../helpers'

/**
 * The box of the group can hold more than its panels and handles, such as a
 * border, a padding, or a gap. jsdom lays nothing out, so the measure runs here.
 */
describe('drag of a resizable handle (real browser)', () => {
	it.each([
		['a plain group', {}],
		['a group with a padding and a border', { padding: 40, border: '4px solid' }],
		['a group with a gap', { gap: 40 }],
	])('keeps the handle under the pointer in %s', (_name, style) => {
		const { container } = renderUI(
			<div style={{ width: 600, height: 200 }}>
				<ResizableGroup style={style}>
					<ResizablePanel>A</ResizablePanel>
					<ResizableHandle />
					<ResizablePanel>B</ResizablePanel>
				</ResizableGroup>
			</div>,
		)

		const panel = getSlot(container, 'resizable-panel')

		const handle = screen.getByRole('separator')

		const { left, top, width, height } = handle.getBoundingClientRect()

		const press = { pointerId: 1, isPrimary: true, button: 0, clientY: top + height / 2 }

		const x = left + width / 2

		const before = panel.getBoundingClientRect().width

		fireEvent.pointerDown(handle, { ...press, clientX: x })

		fireEvent.pointerMove(handle, { ...press, clientX: x + 150 })

		fireEvent.pointerUp(handle, { ...press, clientX: x + 150 })

		expect(panel.getBoundingClientRect().width - before).toBeCloseTo(150, 0)
	})
})
