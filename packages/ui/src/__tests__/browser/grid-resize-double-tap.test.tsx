import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Grid, type GridColumn } from '../../modules/grid'
import { TOUCH_MULTI_TAP_WINDOW } from '../../primitives/touch/use-touch-tap'
import { fireEvent, frames, renderUI } from '../helpers'
import { gridHeader } from '../helpers/grid-cells'
import { resizeHandle } from './helpers/resize-handle'

/**
 * A double tap on the column resize handle auto-sizes the column, as a
 * double-click does. A touch screen sends no double-click, and the touch end
 * of the drag-resize of the engine cancels the mouse events of each tap. The
 * engine ends the drag of the second tap from its touch end listener on the
 * document, and that end writes the width of the drag. Thus only real browser
 * events show that the auto-size comes after that write.
 */
describe('grid resize handle: double tap (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, width: '80px' },
		{ id: 'more', title: 'More', cell: () => 'More' },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Wade Cooper of the long name' },
		{ id: 2, name: 'Arlene McCoy' },
	]

	beforeEach(() => {
		// A script-made pointer is not an active pointer, so the browser refuses to
		// capture it. A real press takes the capture.
		vi.spyOn(Element.prototype, 'setPointerCapture').mockImplementation(() => {})
	})

	async function setup(gridColumns = columns) {
		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid resizable columns={gridColumns} rows={rows} getKey={(row) => row.id} />
			</div>,
		)

		await frames()

		const separator = resizeHandle(container, 'Name')

		const header = gridHeader(container, 'name')

		return { separator, width: () => header.getBoundingClientRect().width }
	}

	/**
	 * Sends the events of a tap of a finger on `target`, in the order of a
	 * browser: the pointer event, then the touch event. As in a browser, the
	 * microtasks run after each event, so React commits the update of each event
	 * before the next event. The finger moves `drift` px before it lifts, as a real
	 * finger does. The pointer events of the tap have a time stamp `later` ms
	 * after the time of the browser.
	 */
	async function tap(target: HTMLElement, drift = 0, later = 0) {
		const rect = target.getBoundingClientRect()

		const x = rect.left + rect.width / 2

		const y = rect.top + rect.height / 2

		const pointer = {
			bubbles: true,
			cancelable: true,
			pointerType: 'touch',
			isPrimary: true,
			pointerId: 7,
			clientY: y,
		}

		const touchAt = (clientX: number) => new Touch({ identifier: 7, target, clientX, clientY: y })

		const dispatch = async (event: Event) => {
			target.dispatchEvent(event)

			await Promise.resolve()
		}

		const send = (type: string, clientX: number) => {
			const event = new PointerEvent(type, { ...pointer, clientX })

			Object.defineProperty(event, 'timeStamp', { value: event.timeStamp + later })

			return dispatch(event)
		}

		await send('pointerdown', x)

		await dispatch(
			new TouchEvent('touchstart', {
				bubbles: true,
				cancelable: true,
				touches: [touchAt(x)],
				changedTouches: [touchAt(x)],
			}),
		)

		if (drift !== 0) {
			await send('pointermove', x + drift)

			await dispatch(
				new TouchEvent('touchmove', {
					bubbles: true,
					cancelable: true,
					touches: [touchAt(x + drift)],
					changedTouches: [touchAt(x + drift)],
				}),
			)
		}

		await send('pointerup', x + drift)

		await dispatch(
			new TouchEvent('touchend', {
				bubbles: true,
				cancelable: true,
				touches: [],
				changedTouches: [touchAt(x + drift)],
			}),
		)
	}

	it('auto-sizes the column to the width that a double-click gives', async () => {
		const { separator, width } = await setup()

		const start = width()

		await tap(separator)

		await frames()

		// One tap is not a double tap.
		expect(width()).toBe(start)

		// The finger drifts on the second tap. The width of that drag must not
		// take the place of the auto-size.
		await tap(separator, 3)

		await frames()

		const tapped = width()

		expect(tapped).toBeGreaterThan(start + 20)

		fireEvent.doubleClick(separator)

		await frames()

		expect(width()).toBe(tapped)
	})

	it('does not auto-size on two taps farther apart than the window', async ({ signal }) => {
		const { separator, width } = await setup()

		signal.throwIfAborted()

		const start = width()

		await tap(separator)

		await tap(separator, 0, TOUCH_MULTI_TAP_WINDOW + 1)

		await frames()

		expect(width()).toBe(start)
	})

	it('auto-sizes a column of the automatic layout in the commit that ends the drag', async () => {
		const error = vi.spyOn(console, 'error')

		// No column has a width, so the browser lays the columns out, and the end of
		// the drag gives the layout back to the browser.
		const { separator, width } = await setup(columns.map(({ width: _, ...column }) => column))

		await tap(separator)

		await tap(separator)

		await frames()

		const tapped = width()

		fireEvent.doubleClick(separator)

		await frames()

		expect(width()).toBe(tapped)

		expect(error).not.toHaveBeenCalled()
	})
})
