import { describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { ResizableGroup, ResizableHandle, ResizablePanel } from '../../../components/resizable'
import { Textarea } from '../../../components/textarea'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { frames, getSlot, renderUI, screen } from '../../helpers'

/**
 * A real swipe of a finger on each resize handle that drags along one axis. The handle keeps the
 * pan of the other axis (`hannou.drag`), so a swipe along that axis that starts on the handle
 * scrolls the box around it and resizes nothing. A swipe along the axis of the handle resizes.
 * Each case resizes first: a swipe that scrolls can leave a fling, and the next touch then
 * stops the fling.
 * The drag starts only when `createAxisGate` gives `drag`, past the slop of a tap. The unit tests
 * of each handle hold the rest of the gate.
 *
 * Rides the coarse instance because only a real touch through the input pipeline of the browser
 * reads `touch-action`, and cancels the pointer of a pan.
 */
describe('resize handle swipe with a finger (real browser)', () => {
	/** A box that scrolls along the block axis, with room to scroll. */
	function Vertical({ children }: { children: React.ReactNode }) {
		return (
			<div data-testid="scroller" className="h-60 overflow-y-auto">
				<div className="h-[1200px] p-4">{children}</div>
			</div>
		)
	}

	/** A swipe up from the middle of the element that `selector` matches, in steps of its height. */
	const swipeUp = (selector: string) =>
		commands.swipeTouch(selector, { x: 0.5, y: 0.5 }, [
			{ x: 0.5, y: 0.3 },
			{ x: 0.5, y: -0.5 },
			{ x: 0.5, y: -1.5 },
		])

	/** A swipe toward the right from the middle of the element, in steps of its width. */
	const swipeRight = (selector: string, distance: number) =>
		commands.swipeTouch(selector, { x: 0.5, y: 0.5 }, [
			{ x: 0.5 + distance / 4, y: 0.5 },
			{ x: 0.5 + distance / 2, y: 0.5 },
			{ x: 0.5 + distance, y: 0.5 },
		])

	it('scrolls past a Resizable handle on a vertical swipe, and resizes on a sideways one', async () => {
		const onSizesChange = vi.fn()

		const { container } = renderUI(
			<Vertical>
				<ResizableGroup className="h-24 w-[400px]" onSizesChange={onSizesChange}>
					<ResizablePanel defaultSize={50}>A</ResizablePanel>
					<ResizableHandle />
					<ResizablePanel defaultSize={50}>B</ResizablePanel>
				</ResizableGroup>
			</Vertical>,
		)

		const scroller = screen.getByTestId('scroller')

		const HANDLE = '[data-slot="resizable-handle"]'

		const handle = getSlot(container, 'resizable-handle')

		await swipeRight(HANDLE, 4)

		await frames()

		expect(onSizesChange).toHaveBeenCalled()

		const size = handle.getAttribute('aria-valuenow')

		expect(Number(size)).toBeGreaterThan(55)

		await swipeUp(HANDLE)

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(handle).toHaveAttribute('aria-valuenow', size)
	})

	it('scrolls past a Grid column resize handle on a vertical swipe, and resizes on a sideways one', async () => {
		type Row = { id: number; name: string }

		const columns: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, width: '120px' },
			{ id: 'more', title: 'More', cell: () => 'More' },
		]

		renderUI(
			<Vertical>
				<div className="w-[600px]">
					<Grid
						resizable
						columns={columns}
						rows={[{ id: 1, name: 'Ada' }]}
						getKey={(row) => row.id}
					/>
				</div>
			</Vertical>,
		)

		await frames()

		const scroller = screen.getByTestId('scroller')

		const HANDLE = 'hr[aria-label="Resize Name"]'

		const handle = screen.getByRole('separator', { name: 'Resize Name' })

		const width = Number(handle.getAttribute('aria-valuenow'))

		await swipeRight(HANDLE, 3)

		await frames()

		const resized = Number(handle.getAttribute('aria-valuenow'))

		expect(resized).toBeGreaterThan(width + 20)

		await swipeUp(HANDLE)

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(Number(handle.getAttribute('aria-valuenow'))).toBe(resized)
	})

	it('scrolls past the grip of a Textarea on a swipe along its edge, and resizes on a swipe across it', async () => {
		const { container } = renderUI(
			<Vertical>
				<div className="w-80">
					<Textarea aria-label="Notes" resize="horizontal" />
				</div>
			</Vertical>,
		)

		const scroller = screen.getByTestId('scroller')

		const field = getSlot<HTMLTextAreaElement>(container, 'textarea')

		const GRIP = '[data-slot="textarea-grip"]'

		await commands.swipeTouch(GRIP, { x: 0.5, y: 0.5 }, [
			{ x: -1, y: 0.5 },
			{ x: -3, y: 0.5 },
		])

		await frames()

		const width = field.style.width

		expect(width).not.toBe('')

		await swipeUp(GRIP)

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(field.style.width).toBe(width)
	})

	it('scrolls past the end edge of a Dashboard tile on a vertical swipe, and resizes on a sideways one', async () => {
		const onValueChange = vi.fn()

		renderUI(
			<Vertical>
				<div className="w-[360px]">
					<Dashboard
						aria-label="Board"
						editing
						layout={{
							defaultValue: [{ id: 'a', x: 0, y: 0, w: 8, h: 10 }],
							onValueChange,
						}}
					>
						<DashboardTile id="a" title="Revenue" minWidth={0} />
					</Dashboard>
				</div>
			</Vertical>,
		)

		await frames()

		const scroller = screen.getByTestId('scroller')

		const EDGE = '[data-slot="dashboard-resize-handle"][data-edge="e"]'

		// The edge is 8px wide, so the steps of its width are short: 12 widths is 96px.
		await swipeRight(EDGE, 12)

		await frames()

		expect(onValueChange).toHaveBeenCalledOnce()

		await swipeUp(EDGE)

		await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0)

		expect(onValueChange).toHaveBeenCalledOnce()
	})
})
