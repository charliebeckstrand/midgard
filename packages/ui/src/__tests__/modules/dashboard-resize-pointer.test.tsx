import { act } from '@testing-library/react'
import type { Ref } from 'react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type {
	DashboardGestureEnd,
	DashboardGestureStart,
	DashboardHandle,
	DashboardLayoutItem,
} from '../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../modules/dashboard'
import { ControlScope } from '../../primitives/control/context'
import { fireEvent, getSlot, present, renderUI, screen, tick } from '../helpers'
import { stubCanvasWidth, useControlledLayout } from '../helpers/dashboard-board'

stubCanvasWidth()

const LAYOUT: DashboardLayoutItem[] = [{ id: 'a', x: 0, y: 0, w: 8, h: 10 }]

/** The spies of one board. */
type Spies = {
	onLayout: (next: DashboardLayoutItem[]) => void
	onResizeStart: (event: DashboardGestureStart) => void
	onResizeEnd: (event: DashboardGestureEnd) => void
}

/** A controlled board with one free-form tile and no width floor. */
function Board({
	editing = true,
	locked = false,
	spies,
}: {
	editing?: boolean
	/** A lock scope around the board, as a `Form` gives while a submit runs. */
	locked?: boolean
	spies: Spies
}) {
	return (
		<ControlScope locked={locked}>
			<Dashboard
				aria-label="Board"
				editing={editing}
				layout={useControlledLayout(LAYOUT, spies.onLayout)}
				onResizeStart={spies.onResizeStart}
				onResizeEnd={spies.onResizeEnd}
			>
				<DashboardTile id="a" title="Revenue" minWidth={0} />
			</Dashboard>
		</ControlScope>
	)
}

/** A board whose layout the test sets. It saves nothing by itself. */
function Held({ value, spies }: { value: DashboardLayoutItem[]; spies: Spies }) {
	return (
		<Dashboard
			aria-label="Board"
			editing
			layout={{ value, onValueChange: spies.onLayout }}
			onResizeStart={spies.onResizeStart}
			onResizeEnd={spies.onResizeEnd}
		>
			<DashboardTile id="a" title="Revenue" minWidth={0} />
		</Dashboard>
	)
}

/** Fresh spies for one case. */
function makeSpies() {
	return { onLayout: vi.fn(), onResizeStart: vi.fn(), onResizeEnd: vi.fn() }
}

/** The east splitter of the tile. */
function eastSplitter(): HTMLElement {
	const [east] = screen.getAllByRole('separator', { name: 'Resize Revenue' })

	if (east === undefined) throw new Error('The tile has no east splitter.')

	return east
}

/** The painted grid area of the tile. */
function area(container: HTMLElement): string {
	return getSlot(container, 'dashboard-tile').style.gridArea
}

/** Presses the east splitter and moves it 100 px to the right, two columns at a 50 px pitch. */
function pressAndMove(east: HTMLElement): void {
	fireEvent.pointerDown(east, {
		pointerId: 1,
		isPrimary: true,
		button: 0,
		clientX: 400,
		clientY: 0,
	})

	fireEvent.pointerMove(east, { pointerId: 1, clientX: 500, clientY: 0 })
}

describe('Dashboard pointer resize', () => {
	it('commits the east edge once, with one start and one end', () => {
		const spies = makeSpies()

		const { container } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		pressAndMove(east)

		expect(spies.onResizeStart).toHaveBeenCalledExactlyOnceWith({ id: 'a', layout: LAYOUT })

		expect(east).toHaveAttribute('data-resizing')

		expect(area(container)).toBe('1 / 1 / span 10 / span 10')

		fireEvent.pointerUp(east, { pointerId: 1 })

		const committed = [{ id: 'a', x: 0, y: 0, w: 10, h: 10 }]

		expect(spies.onLayout).toHaveBeenCalledExactlyOnceWith(committed)

		expect(spies.onResizeEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: false,
			layout: committed,
		})

		expect(east.hasPointerCapture(1)).toBe(false)

		// The gesture detached its listeners, so a late release ends nothing again.
		fireEvent.pointerUp(east, { pointerId: 1 })

		fireEvent.lostPointerCapture(east, { pointerId: 1 })

		expect(spies.onResizeEnd).toHaveBeenCalledTimes(1)

		expect(spies.onLayout).toHaveBeenCalledTimes(1)

		expect(area(container)).toBe('1 / 1 / span 10 / span 10')
	})

	/** The count of the splitters that the keyboard reaches. */
	const countSplitters = () => screen.getAllByRole('separator', { name: 'Resize Revenue' }).length

	it('keeps a focused end splitter at the end of the board until the focus leaves', () => {
		renderUI(<Board spies={makeSpies()} />)

		const east = eastSplitter()

		act(() => east.focus())

		fireEvent.keyDown(east, { key: 'End' })

		expect(east).toHaveAttribute('aria-valuenow', '24')

		expect(east).toHaveFocus()

		act(() => east.blur())

		expect(countSplitters()).toBe(1)
	})

	it('forgets the focused splitter when edit mode ends', async () => {
		const spies = makeSpies()

		const { rerender } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		act(() => east.focus())

		fireEvent.keyDown(east, { key: 'End' })

		rerender(<Board editing={false} spies={spies} />)

		// The header row measures its title again at rest.
		await act(tick)

		rerender(<Board spies={spies} />)

		expect(countSplitters()).toBe(1)
	})

	it('scrolls a focused splitter into view after a keyboard step, and not during a pointer resize', () => {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		renderUI(<Board spies={makeSpies()} />)

		const east = eastSplitter()

		act(() => east.focus())

		// The edge follows the pointer through a scroll, so a scroll here changes the span again.
		pressAndMove(east)

		fireEvent.pointerUp(east, { pointerId: 1 })

		expect(east).toHaveAttribute('aria-valuenow', '10')

		expect(scroll).not.toHaveBeenCalled()

		fireEvent.keyDown(east, { key: 'ArrowRight' })

		expect(east).toHaveAttribute('aria-valuenow', '11')

		expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' })

		expect(scroll.mock.contexts[0]).toBe(east)
	})

	it('reverts the preview on Escape, and ends as canceled', () => {
		const spies = makeSpies()

		const { container } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		pressAndMove(east)

		expect(area(container)).toBe('1 / 1 / span 10 / span 10')

		const passed = fireEvent.keyDown(document.body, { key: 'Escape' })

		// The resize takes the press, so no surface around the board also closes.
		expect(passed).toBe(false)

		expect(area(container)).toBe('1 / 1 / span 10 / span 8')

		expect(east.hasPointerCapture(1)).toBe(false)

		expect(spies.onLayout).not.toHaveBeenCalled()

		expect(spies.onResizeEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: LAYOUT,
		})

		// The gesture detached its window listener, so a later Escape passes.
		expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true)
	})

	it.each([
		['pointercancel', (east: HTMLElement) => fireEvent.pointerCancel(east, { pointerId: 1 })],
		[
			'lostpointercapture',
			(east: HTMLElement) => fireEvent.lostPointerCapture(east, { pointerId: 1 }),
		],
	])('reverts the preview on %s, and ends as canceled', (_, end) => {
		const spies = makeSpies()

		const { container } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		pressAndMove(east)

		end(east)

		expect(area(container)).toBe('1 / 1 / span 10 / span 8')

		expect(spies.onLayout).not.toHaveBeenCalled()

		expect(spies.onResizeEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: LAYOUT,
		})
	})

	it('cancels a release after an outside move, so the move stays', () => {
		const spies = makeSpies()

		const { container, rerender } = renderUI(<Held value={LAYOUT} spies={spies} />)

		const east = eastSplitter()

		pressAndMove(east)

		const moved = [{ id: 'a', x: 0, y: 30, w: 8, h: 10 }]

		rerender(<Held value={moved} spies={spies} />)

		fireEvent.pointerUp(east, { pointerId: 1 })

		expect(spies.onLayout).not.toHaveBeenCalled()

		expect(spies.onResizeEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: moved,
		})

		expect(area(container)).toBe('31 / 1 / span 10 / span 8')
	})

	it('ends a resize as canceled when edit mode ends, and detaches its listeners', () => {
		const spies = makeSpies()

		const { container, rerender } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		pressAndMove(east)

		// The splitter unmounts, so its own listeners can no longer end the gesture.
		rerender(<Board editing={false} spies={spies} />)

		expect(east).not.toBeInTheDocument()

		expect(area(container)).toBe('1 / 1 / span 10 / span 8')

		expect(east.hasPointerCapture(1)).toBe(false)

		expect(spies.onLayout).not.toHaveBeenCalled()

		expect(spies.onResizeEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: LAYOUT,
		})

		expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true)
	})

	it('ends a resize as canceled when the board unmounts, and detaches its listeners', () => {
		const spies = makeSpies()

		const { unmount } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		pressAndMove(east)

		unmount()

		expect(east.hasPointerCapture(1)).toBe(false)

		expect(spies.onLayout).not.toHaveBeenCalled()

		expect(spies.onResizeEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: LAYOUT,
		})

		expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true)
	})

	/** A board with Revenue under a gap and Traffic beside it. The test sets the layout and the tiles. */
	function Pair({
		value,
		withTraffic = true,
		board,
		spies,
	}: {
		value: DashboardLayoutItem[]
		withTraffic?: boolean
		board: Ref<DashboardHandle>
		spies: Spies
	}) {
		return (
			<Dashboard
				ref={board}
				aria-label="Board"
				editing
				layout={{ value, onValueChange: spies.onLayout }}
				onResizeStart={spies.onResizeStart}
				onResizeEnd={spies.onResizeEnd}
			>
				<DashboardTile id="a" title="Revenue" minWidth={0} />

				{withTraffic && <DashboardTile id="b" title="Traffic" minWidth={0} />}
			</Dashboard>
		)
	}

	it('ends a resize as canceled when the app removes its tile, and frees the board', () => {
		const spies = makeSpies()

		const board = createRef<DashboardHandle>()

		const pair: DashboardLayoutItem[] = [
			{ id: 'a', x: 0, y: 10, w: 8, h: 10 },
			{ id: 'b', x: 8, y: 0, w: 8, h: 10 },
		]

		const { container, rerender } = renderUI(<Pair value={pair} board={board} spies={spies} />)

		const [east] = screen.getAllByRole('separator', { name: 'Resize Traffic' })

		if (east === undefined) throw new Error('Traffic has no east splitter.')

		pressAndMove(east)

		const removed = pair.filter((item) => item.id !== 'b')

		rerender(<Pair value={removed} withTraffic={false} board={board} spies={spies} />)

		expect(spies.onResizeEnd).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: 'b', canceled: true }),
		)

		expect(east.hasPointerCapture(1)).toBe(false)

		expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true)

		let moved = false

		act(() => {
			moved = board.current?.tidy() ?? false
		})

		expect(moved).toBe(true)

		expect(spies.onLayout).toHaveBeenCalledExactlyOnceWith([{ id: 'a', x: 0, y: 0, w: 8, h: 10 }])

		// The app keeps its own layout, and moves Revenue down.
		rerender(
			<Pair
				value={[{ id: 'a', x: 0, y: 30, w: 8, h: 10 }]}
				withTraffic={false}
				board={board}
				spies={spies}
			/>,
		)

		expect(area(container)).toBe('31 / 1 / span 10 / span 8')

		expect(spies.onResizeEnd).toHaveBeenCalledTimes(1)
	})

	// A secondary button is not the primary button. On macOS a Ctrl-click is the secondary
	// click: it sends button 0 with ctrlKey and opens a context menu. A second pointer is not
	// the primary pointer. None of these presses starts a resize. The secondary button row
	// sets isPrimary, so only the button check stops it.
	it.each([
		['a secondary button', { isPrimary: true, button: 2 }],
		['a macOS Ctrl-click', { isPrimary: true, ctrlKey: true }],
		['a pointer that is not primary', { isPrimary: false }],
	])('starts nothing on %s', (_name, press) => {
		const spies = makeSpies()

		const { container } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		fireEvent.pointerDown(east, { pointerId: 1, button: 0, clientX: 400, clientY: 0, ...press })

		expect(east.hasPointerCapture(1)).toBe(false)

		expect(container.querySelector('[data-resizing]')).toBeNull()

		fireEvent.pointerMove(east, { pointerId: 1, clientX: 500, clientY: 0 })

		fireEvent.pointerUp(east, { pointerId: 1 })

		expect(area(container)).toBe('1 / 1 / span 10 / span 8')

		expect(spies.onResizeStart).not.toHaveBeenCalled()

		expect(spies.onResizeEnd).not.toHaveBeenCalled()

		expect(spies.onLayout).not.toHaveBeenCalled()
	})

	// While a pen or a mouse resizes, the first touch of a palm is also a primary press.
	it('keeps the resize on the pointer that started it when a palm presses', () => {
		const spies = makeSpies()

		const { container } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		pressAndMove(east)

		fireEvent.pointerDown(east, {
			pointerId: 2,
			isPrimary: true,
			button: 0,
			clientX: 0,
			clientY: 0,
		})

		fireEvent.pointerMove(east, { pointerId: 2, clientX: 0, clientY: 0 })

		fireEvent.pointerUp(east, { pointerId: 2 })

		expect(spies.onResizeStart).toHaveBeenCalledTimes(1)

		expect(spies.onResizeEnd).not.toHaveBeenCalled()

		expect(area(container)).toBe('1 / 1 / span 10 / span 10')

		fireEvent.pointerUp(east, { pointerId: 1 })

		expect(spies.onLayout).toHaveBeenCalledExactlyOnceWith([{ id: 'a', x: 0, y: 0, w: 10, h: 10 }])

		expect(spies.onResizeEnd).toHaveBeenCalledTimes(1)
	})

	it('keeps the resize when a palm presses another splitter, and that press ends', () => {
		const spies = makeSpies()

		const { container } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		const corner = container.querySelector<HTMLElement>('[data-edge="se"]')

		if (corner === null) throw new Error('The tile has no corner splitter.')

		pressAndMove(east)

		const palm = { pointerId: 2, isPrimary: true, button: 0, clientX: 0, clientY: 0 }

		fireEvent.pointerDown(corner, palm)

		fireEvent.pointerUp(corner, palm)

		expect(spies.onResizeEnd).not.toHaveBeenCalled()

		expect(spies.onLayout).not.toHaveBeenCalled()

		expect(area(container)).toBe('1 / 1 / span 10 / span 10')

		fireEvent.pointerUp(east, { pointerId: 1 })

		expect(spies.onLayout).toHaveBeenCalledExactlyOnceWith([{ id: 'a', x: 0, y: 0, w: 10, h: 10 }])

		expect(spies.onResizeEnd).toHaveBeenCalledTimes(1)
	})

	it('holds the cursor of the corner at rest while it drags in a right-to-left markup', () => {
		const spies = makeSpies()

		const { container } = renderUI(
			<div dir="rtl">
				<Board spies={spies} />
			</div>,
		)

		const corner = container.querySelector<HTMLElement>('[data-edge="se"]')

		if (corner === null) throw new Error('The tile has no corner splitter.')

		fireEvent.pointerDown(corner, { pointerId: 1, isPrimary: true, button: 0, clientX: 0 })

		expect(document.head.querySelector('style[data-drag-cursor]')).toHaveTextContent('nesw-resize')

		fireEvent.pointerUp(corner, { pointerId: 1 })
	})

	it('ends a live resize as canceled when a lock arrives, so the release commits nothing', () => {
		const spies = makeSpies()

		const { container, rerender } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		pressAndMove(east)

		rerender(<Board spies={spies} locked />)

		expect(spies.onResizeEnd).toHaveBeenCalledExactlyOnceWith({
			id: 'a',
			canceled: true,
			layout: LAYOUT,
		})

		fireEvent.pointerUp(east, { pointerId: 1 })

		expect(spies.onLayout).not.toHaveBeenCalled()

		expect(area(container)).toBe('1 / 1 / span 10 / span 8')
	})

	it('starts no resize under a lock, from the pointer or the keyboard, and marks the splitter', () => {
		const spies = makeSpies()

		renderUI(<Board spies={spies} locked />)

		const east = eastSplitter()

		expect(east).toHaveAttribute('aria-disabled', 'true')

		pressAndMove(east)

		fireEvent.pointerUp(east, { pointerId: 1 })

		act(() => east.focus())

		fireEvent.keyDown(east, { key: 'ArrowRight' })

		expect(spies.onResizeStart).not.toHaveBeenCalled()

		expect(spies.onLayout).not.toHaveBeenCalled()
	})

	// An edge keeps the pan of the other axis, so a finger resizes it only once it
	// moves along the axis of the edge. The corner drags along both axes, so it
	// resizes from the first move.
	it('resizes an edge with a finger only when it moves along the axis of the edge', () => {
		const spies = makeSpies()

		const { container } = renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		const finger = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 }

		fireEvent.pointerDown(east, { ...finger, clientX: 400, clientY: 0 })

		fireEvent.pointerMove(east, { ...finger, clientX: 410, clientY: 60 })

		fireEvent.pointerMove(east, { ...finger, clientX: 500, clientY: 60 })

		fireEvent.pointerUp(east, { ...finger, clientX: 500, clientY: 60 })

		expect(spies.onResizeStart).not.toHaveBeenCalled()

		expect(area(container)).toBe('1 / 1 / span 10 / span 8')

		fireEvent.pointerDown(east, { ...finger, clientX: 400, clientY: 0 })

		fireEvent.pointerMove(east, { ...finger, clientX: 500, clientY: 6 })

		expect(spies.onResizeStart).toHaveBeenCalledOnce()

		expect(area(container)).toBe('1 / 1 / span 10 / span 10')

		fireEvent.pointerUp(east, { ...finger, clientX: 500, clientY: 6 })

		const corner = present(
			container.querySelector<HTMLElement>('[data-slot="dashboard-resize-handle"][data-edge="se"]'),
			'the corner',
		)

		fireEvent.pointerDown(corner, { ...finger, pointerId: 2, clientX: 500, clientY: 500 })

		expect(spies.onResizeStart).toHaveBeenCalledTimes(2)

		fireEvent.pointerUp(corner, { ...finger, pointerId: 2, clientX: 500, clientY: 500 })
	})

	// A pen has no implicit capture. A pen that leaves the thin edge while the
	// press waits must still send its release to the edge, which frees the board.
	it('captures a pen on an edge at the press, before the press resizes', () => {
		const spies = makeSpies()

		renderUI(<Board spies={spies} />)

		const east = eastSplitter()

		const pen = { pointerId: 1, pointerType: 'pen', isPrimary: true, button: 0 }

		fireEvent.pointerDown(east, { ...pen, clientX: 400, clientY: 0 })

		expect(east.hasPointerCapture(1)).toBe(true)

		expect(spies.onResizeStart).not.toHaveBeenCalled()

		fireEvent.pointerUp(east, { ...pen, clientX: 400, clientY: 0 })

		expect(east.hasPointerCapture(1)).toBe(false)
	})
})
