import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ResizableGroup, ResizableHandle, ResizablePanel } from '../../components/resizable'
import { act, allBySlot, bySlot, fireEvent, getSlot, present, renderUI, screen } from '../helpers'

type PanelProps = Omit<ComponentProps<typeof ResizablePanel>, 'children'>

/**
 * Renders a group with panel A, a handle, and panel B. The props in `group`,
 * `a`, and `b` go to the group and to each panel.
 */
function renderPair({
	group,
	a,
	b,
}: {
	group?: Omit<ComponentProps<typeof ResizableGroup>, 'children'>
	a?: PanelProps
	b?: PanelProps
} = {}) {
	return renderUI(
		<ResizableGroup {...group}>
			<ResizablePanel {...a}>A</ResizablePanel>
			<ResizableHandle />
			<ResizablePanel {...b}>B</ResizablePanel>
		</ResizableGroup>,
	)
}

/** Gives the panels an equal share of `width` px. jsdom lays nothing out. */
function measurePanels(container: HTMLElement, width: number) {
	const panels = allBySlot(container, 'resizable-panel')

	for (const panel of panels) {
		panel.getBoundingClientRect = () =>
			DOMRect.fromRect({ width: width / panels.length, height: 20 })
	}
}

describe('Resizable', () => {
	it('handle is a separator', () => {
		const { container } = renderPair()

		expect(screen.getByRole('separator')).toBe(bySlot(container, 'resizable-handle'))
	})

	it('renders a panel outside a group at its defaultSize', () => {
		const { container } = renderUI(<ResizablePanel defaultSize={30}>A</ResizablePanel>)

		const panel = bySlot(container, 'resizable-panel')

		expect(panel).toHaveStyle({ flex: '30 0 0px' })

		expect(panel).not.toHaveAttribute('id')
	})

	it('names the panel before each handle in aria-controls', () => {
		const { container } = renderUI(
			<ResizableGroup>
				<ResizablePanel>A</ResizablePanel>
				<ResizableHandle />
				<ResizablePanel>B</ResizablePanel>
				<ResizableHandle />
				<ResizablePanel>C</ResizablePanel>
			</ResizableGroup>,
		)

		const panels = allBySlot(container, 'resizable-panel')

		const handles = allBySlot(container, 'resizable-handle')

		expect(new Set(panels.map((panel) => panel.id)).size).toBe(3)

		// The primary pane of each splitter is the panel before it, whose size the value gives.
		expect(handles.map((handle) => handle.getAttribute('aria-controls'))).toEqual([
			panels[0]?.id,
			panels[1]?.id,
		])
	})

	it('reports the separator orientation perpendicular to the group axis', () => {
		const { container } = renderPair({ group: { orientation: 'horizontal' } })

		// Side-by-side panels are separated by a vertical bar; a separator's
		// orientation is its own, not the group's flex axis.
		expect(bySlot(container, 'resizable-handle')).toHaveAttribute('aria-orientation', 'vertical')
	})

	it('accepts a custom handle label and defaults to Resize', () => {
		const { container, rerender } = renderPair()

		expect(bySlot(container, 'resizable-handle')).toHaveAttribute('aria-label', 'Resize')

		rerender(
			<ResizableGroup>
				<ResizablePanel>A</ResizablePanel>
				<ResizableHandle aria-label="Resize sidebar" />
				<ResizablePanel>B</ResizablePanel>
			</ResizableGroup>,
		)

		expect(bySlot(container, 'resizable-handle')).toHaveAttribute('aria-label', 'Resize sidebar')
	})

	it('handle is focusable', () => {
		const { container } = renderPair()

		expect(bySlot(container, 'resizable-handle')).toHaveAttribute('tabindex', '0')
	})

	it('sets orientation data attribute', () => {
		const { container } = renderPair({ group: { orientation: 'vertical' } })

		expect(bySlot(container, 'resizable-group')).toHaveAttribute('data-orientation', 'vertical')
	})

	it('panels have flex style based on default sizes', () => {
		const { container } = renderPair({ a: { defaultSize: 70 }, b: { defaultSize: 30 } })

		const panels = allBySlot(container, 'resizable-panel')

		expect(panels[0]?.style.flex).toBe('70 0 0px')

		expect(panels[1]?.style.flex).toBe('30 0 0px')
	})

	it('handle has aria-valuenow reflecting panel size', () => {
		const { container } = renderPair({ a: { defaultSize: 70 }, b: { defaultSize: 30 } })

		expect(bySlot(container, 'resizable-handle')).toHaveAttribute('aria-valuenow', '70')
	})

	it('handle has aria-valuemin and aria-valuemax', () => {
		const { container } = renderPair({
			a: { defaultSize: 50, minSize: 20, maxSize: 80 },
			b: { defaultSize: 50 },
		})

		const handle = bySlot(container, 'resizable-handle')

		expect(handle).toHaveAttribute('aria-valuemin', '20')

		expect(handle).toHaveAttribute('aria-valuemax', '80')
	})
})

describe('Resizable: anchors', () => {
	it('takes the slot that a consumer gives a handle', () => {
		renderUI(
			<ResizableGroup>
				<ResizablePanel>A</ResizablePanel>
				<ResizableHandle data-slot="divider" />
				<ResizablePanel>B</ResizablePanel>
			</ResizableGroup>,
		)

		expect(screen.getByRole('separator')).toHaveAttribute('data-slot', 'divider')
	})

	it('keeps the slot that the group measures when a consumer gives another', () => {
		const { container } = renderUI(
			<ResizableGroup>
				<ResizablePanel data-slot="sidebar">A</ResizablePanel>
				<ResizableHandle />
				<ResizablePanel>B</ResizablePanel>
			</ResizableGroup>,
		)

		expect(allBySlot(container, 'resizable-panel')).toHaveLength(2)
	})
})

describe('Resizable: Fragments', () => {
	it('reads a panel and a handle in a Fragment as direct children', () => {
		const tail = (
			<>
				<ResizableHandle aria-label="Resize B" />
				<ResizablePanel defaultSize={20} minSize={10}>
					C
				</ResizablePanel>
			</>
		)

		const { container } = renderUI(
			<ResizableGroup>
				<ResizablePanel defaultSize={40}>A</ResizablePanel>
				<ResizableHandle aria-label="Resize A" />
				<ResizablePanel defaultSize={40}>B</ResizablePanel>
				{tail}
			</ResizableGroup>,
		)

		const [, second, third] = allBySlot(container, 'resizable-panel')

		const handle = screen.getByRole('separator', { name: 'Resize B' })

		expect(handle).toControl(present(second, 'panel B'))

		expect(handle).toHaveAttribute('aria-valuemax', '50')

		expect(third).toHaveStyle({ flex: '20 0 0px' })
	})

	it('keeps the content of a panel when a Fragment of panels leaves', () => {
		function Group({ open }: { open: boolean }) {
			return (
				<ResizableGroup>
					{open && (
						<>
							<ResizablePanel>A</ResizablePanel>
							<ResizableHandle />
						</>
					)}
					<ResizablePanel>
						<input aria-label="Name" />
					</ResizablePanel>
				</ResizableGroup>
			)
		}

		const { rerender } = renderUI(<Group open />)

		const input = screen.getByRole('textbox', { name: 'Name' })

		rerender(<Group open={false} />)

		expect(screen.getByRole('textbox', { name: 'Name' })).toBe(input)
	})
})

describe('Resizable: handle range', () => {
	// The range is where the left panel can go while both panels keep their bounds
	// (B08-C07). Before, it was the left panel's own bounds, so a constrained
	// neighbor made the reported ends unreachable.
	it('takes the maximum from the right minSize', () => {
		const { container } = renderPair({
			a: { defaultSize: 50 },
			b: { defaultSize: 50, minSize: 20 },
		})

		const handle = bySlot(container, 'resizable-handle')

		expect(handle).toHaveAttribute('aria-valuemin', '0')

		expect(handle).toHaveAttribute('aria-valuemax', '80')
	})

	it('takes the minimum from the right maxSize', () => {
		const { container } = renderPair({
			a: { defaultSize: 50 },
			b: { defaultSize: 50, maxSize: 55 },
		})

		expect(bySlot(container, 'resizable-handle')).toHaveAttribute('aria-valuemin', '45')
	})

	it('reads the range of the pair, not of the group, with three panels', () => {
		const { container } = renderUI(
			<ResizableGroup>
				<ResizablePanel defaultSize={1}>A</ResizablePanel>
				<ResizableHandle />
				<ResizablePanel defaultSize={1}>B</ResizablePanel>
				<ResizableHandle />
				<ResizablePanel defaultSize={2}>C</ResizablePanel>
			</ResizableGroup>,
		)

		const [first] = allBySlot(container, 'resizable-handle')

		// The pair A + B holds 50 of the 100, so A reaches 50 at most.
		expect(first).toHaveAttribute('aria-valuemax', '50')
	})
})

describe('Resizable: keyboard', () => {
	// Each row presses one key on the handle between two 50% panels and reads the
	// last sizes reported.
	it.each<
		[
			string,
			{ orientation?: 'horizontal' | 'vertical'; minSize?: number; maxSize?: number },
			{ key: string; shiftKey?: boolean },
			number[],
		]
	>([
		[
			'ArrowRight grows the left panel by 5% in a horizontal group',
			{},
			{ key: 'ArrowRight' },
			[55, 45],
		],
		[
			'ArrowLeft shrinks the left panel by 5% in a horizontal group',
			{},
			{ key: 'ArrowLeft' },
			[45, 55],
		],
		['Shift + arrow uses a 10% step', {}, { key: 'ArrowRight', shiftKey: true }, [60, 40]],
		['PageUp grows the left panel by 10%', {}, { key: 'PageUp' }, [60, 40]],
		['PageDown shrinks the left panel by 10%', {}, { key: 'PageDown' }, [40, 60]],
		[
			'PageUp grows the top panel in a vertical group',
			{ orientation: 'vertical' },
			{ key: 'PageUp' },
			[60, 40],
		],
		['Home collapses the left panel to its minimum', { minSize: 10 }, { key: 'Home' }, [10, 90]],
		['End grows the left panel to its maximum', { maxSize: 90 }, { key: 'End' }, [90, 10]],
		[
			'ArrowDown grows the top panel in a vertical group',
			{ orientation: 'vertical' },
			{ key: 'ArrowDown' },
			[55, 45],
		],
	])('%s', (_name, { orientation, minSize, maxSize }, key, expected) => {
		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { orientation, onSizesChange },
			a: { defaultSize: 50, minSize, maxSize },
			b: { defaultSize: 50 },
		})

		fireEvent.keyDown(getSlot(container, 'resizable-handle'), key)

		expect(onSizesChange.mock.calls.at(-1)?.[0]).toEqual(expected)
	})

	// A chord such as Alt+ArrowLeft (history back) is for the browser. An arrow
	// key off the axis of the group also stays with the browser.
	it.each([
		['ArrowUp in a horizontal group', 'ArrowUp', {}],
		['Alt+ArrowLeft', 'ArrowLeft', { altKey: true }],
		['Ctrl+Home', 'Home', { ctrlKey: true }],
		['Cmd+ArrowRight', 'ArrowRight', { metaKey: true }],
	])('ignores %s and keeps its default', (_name, key, modifier) => {
		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		const proceeded = fireEvent.keyDown(getSlot(container, 'resizable-handle'), {
			key,
			...modifier,
		})

		expect(proceeded).toBe(true)

		expect(onSizesChange).not.toHaveBeenCalled()
	})

	it('reports nothing for a step at a bound', () => {
		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange },
			a: { defaultSize: 10, minSize: 10 },
			b: { defaultSize: 90 },
		})

		fireEvent.keyDown(getSlot(container, 'resizable-handle'), { key: 'ArrowLeft' })

		expect(onSizesChange).not.toHaveBeenCalled()
	})
})

describe('Resizable: double-click', () => {
	it('moves the handle back to the default sizes of its panels', () => {
		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		const handle = getSlot(container, 'resizable-handle')

		fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true })

		fireEvent.doubleClick(handle)

		expect(onSizesChange.mock.calls.at(-1)?.[0]).toEqual([50, 50])

		expect(handle).toHaveAttribute('aria-valuenow', '50')
	})

	it('resets only the pair beside the handle, in the ratio of their defaults', () => {
		const onSizesChange = vi.fn()

		const { container } = renderUI(
			<ResizableGroup onSizesChange={onSizesChange}>
				<ResizablePanel defaultSize={20}>A</ResizablePanel>
				<ResizableHandle />
				<ResizablePanel defaultSize={30}>B</ResizablePanel>
				<ResizableHandle />
				<ResizablePanel defaultSize={50}>C</ResizablePanel>
			</ResizableGroup>,
		)

		const [first, second] = allBySlot(container, 'resizable-handle')

		if (!first || !second) throw new Error('two handles')

		fireEvent.keyDown(first, { key: 'ArrowRight' })

		fireEvent.keyDown(second, { key: 'ArrowRight', shiftKey: true })

		expect(onSizesChange.mock.calls.at(-1)?.[0]).toEqual([25, 35, 40])

		// B and C hold 75%. Their defaults are 30 and 50, so B gets 3/8 of it.
		fireEvent.doubleClick(second)

		expect(onSizesChange.mock.calls.at(-1)?.[0]).toEqual([25, 28.125, 46.875])
	})

	it('keeps a drag that the second press of a double-click makes', () => {
		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		measurePanels(container, 200)

		const handle = getSlot(container, 'resizable-handle')

		const press = { pointerId: 1, isPrimary: true, button: 0, clientY: 0 }

		fireEvent.pointerDown(handle, { ...press, clientX: 100 })

		fireEvent.pointerMove(handle, { ...press, clientX: 140 })

		fireEvent.pointerUp(handle, { ...press, clientX: 140 })

		fireEvent.doubleClick(handle)

		expect(onSizesChange.mock.calls.at(-1)?.[0]).toEqual([70, 30])
	})

	it('resets on a double-click whose press moves less than a tap', () => {
		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		measurePanels(container, 200)

		const handle = getSlot(container, 'resizable-handle')

		const press = { pointerId: 1, isPrimary: true, button: 0, clientY: 0 }

		fireEvent.pointerDown(handle, { ...press, clientX: 100 })

		fireEvent.pointerMove(handle, { ...press, clientX: 102 })

		fireEvent.pointerUp(handle, { ...press, clientX: 102 })

		fireEvent.doubleClick(handle)

		expect(onSizesChange.mock.calls.at(-1)?.[0]).toEqual([50, 50])
	})

	it('lets the consumer cancel the reset', () => {
		const onSizesChange = vi.fn()

		const { container } = renderUI(
			<ResizableGroup onSizesChange={onSizesChange}>
				<ResizablePanel>A</ResizablePanel>
				<ResizableHandle onDoubleClick={(event) => event.preventDefault()} />
				<ResizablePanel>B</ResizablePanel>
			</ResizableGroup>,
		)

		const handle = getSlot(container, 'resizable-handle')

		fireEvent.keyDown(handle, { key: 'ArrowRight' })

		fireEvent.doubleClick(handle)

		expect(onSizesChange).toHaveBeenCalledOnce()

		expect(handle).toHaveAttribute('aria-valuenow', '55')
	})

	it('reports nothing for a double-click at the default sizes', () => {
		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		fireEvent.doubleClick(getSlot(container, 'resizable-handle'))

		expect(onSizesChange).not.toHaveBeenCalled()
	})

	it('reports the reset after the drag brackets of its two presses', () => {
		const onSizesChange = vi.fn()
		const onResizeEnd = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange, onResizeEnd },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		measurePanels(container, 200)

		const handle = getSlot(container, 'resizable-handle')

		fireEvent.keyDown(handle, { key: 'ArrowRight' })

		const press = { pointerId: 1, isPrimary: true, button: 0, clientX: 110, clientY: 0 }

		for (let count = 0; count < 2; count++) {
			fireEvent.pointerDown(handle, press)

			fireEvent.pointerUp(handle, press)
		}

		fireEvent.doubleClick(handle)

		expect(onResizeEnd).toHaveBeenCalledTimes(2)

		expect(onSizesChange.mock.calls.at(-1)?.[0]).toEqual([50, 50])

		// A consumer that persists from onResizeEnd alone misses the reset.
		const lastEnd = Math.max(...onResizeEnd.mock.invocationCallOrder)

		const lastChange = Math.max(...onSizesChange.mock.invocationCallOrder)

		expect(lastChange).toBeGreaterThan(lastEnd)
	})
})

describe('Resizable: drag', () => {
	it('sets data-dragging on the handle during pointer drag', () => {
		const { container } = renderPair({ a: { defaultSize: 50 }, b: { defaultSize: 50 } })

		measurePanels(container, 200)

		const handle = getSlot(container, 'resizable-handle')

		fireEvent.pointerDown(handle, { isPrimary: true, button: 0, clientX: 100, clientY: 0 })

		expect(handle).toHaveAttribute('data-dragging')

		fireEvent.pointerUp(handle)

		expect(handle).not.toHaveAttribute('data-dragging')
	})

	it('ends a drag at its release after a panel before its handle leaves the group', () => {
		const onResizeStart = vi.fn()

		const onResizeEnd = vi.fn()

		function Group({ withFirst }: { withFirst: boolean }) {
			return (
				<ResizableGroup onResizeStart={onResizeStart} onResizeEnd={onResizeEnd}>
					{withFirst && <ResizablePanel key="a">A</ResizablePanel>}
					{withFirst && <ResizableHandle />}
					<ResizablePanel key="b">B</ResizablePanel>
					<ResizableHandle aria-label="Resize C" />
					<ResizablePanel key="c">C</ResizablePanel>
				</ResizableGroup>
			)
		}

		const { container, rerender } = renderUI(<Group withFirst />)

		measurePanels(container, 300)

		const handle = screen.getByRole('separator', { name: 'Resize C' })

		const press = { pointerId: 1, isPrimary: true, button: 0, clientY: 0 }

		fireEvent.pointerDown(handle, { ...press, clientX: 200 })

		expect(onResizeStart).toHaveBeenCalledExactlyOnceWith(1)

		rerender(<Group withFirst={false} />)

		fireEvent.pointerUp(handle, { ...press, clientX: 200 })

		expect(onResizeEnd).toHaveBeenCalledExactlyOnceWith(1)

		expect(handle).not.toHaveAttribute('data-dragging')

		// The group takes the next press.
		fireEvent.pointerDown(handle, { ...press, clientX: 150 })

		expect(onResizeStart).toHaveBeenCalledTimes(2)

		expect(handle).toHaveAttribute('data-dragging')
	})

	it('puts back the sizes of the start when Escape cancels a drag', async () => {
		const onSizesChange = vi.fn()

		const onResizeEnd = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange, onResizeEnd },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		measurePanels(container, 200)

		const handle = getSlot(container, 'resizable-handle')

		const press = { pointerId: 1, isPrimary: true, button: 0, clientY: 0 }

		fireEvent.pointerDown(handle, { ...press, clientX: 100 })

		fireEvent.pointerMove(handle, { ...press, clientX: 140 })

		fireEvent.pointerUp(handle, { ...press, clientX: 140 })

		expect(onSizesChange).toHaveBeenLastCalledWith([70, 30])

		fireEvent.pointerDown(handle, { ...press, clientX: 140 })

		fireEvent.pointerMove(handle, { ...press, clientX: 160 })

		// The handle commits one move in each frame.
		await act(() => new Promise(requestAnimationFrame))

		expect(handle).toHaveAttribute('aria-valuenow', '80')

		fireEvent.keyDown(window, { key: 'Escape' })

		expect(onSizesChange).toHaveBeenLastCalledWith([70, 30])

		expect(handle).toHaveAttribute('aria-valuenow', '70')

		expect(handle).not.toHaveAttribute('data-dragging')

		expect(onResizeEnd).toHaveBeenCalledTimes(2)
	})

	it.each([
		['a secondary mouse button', { isPrimary: true, button: 2 }],
		['a macOS Ctrl-click', { isPrimary: true, button: 0, ctrlKey: true }],
		['a pointer that is not primary', { isPrimary: false, button: 0 }],
	])('ignores %s', (_name, init) => {
		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { onSizesChange },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		// The panels take the width that the other cases give. With no width, every press fails
		// the size guard, and the button filter decides nothing.
		measurePanels(container, 200)

		const handle = getSlot(container, 'resizable-handle')

		fireEvent.pointerDown(handle, { clientX: 100, clientY: 0, ...init })

		expect(handle).not.toHaveAttribute('data-dragging')

		expect(onSizesChange).not.toHaveBeenCalled()
	})

	it('drags with a finger only when it moves along the axis of the group', () => {
		const onResizeStart = vi.fn()

		const onSizesChange = vi.fn()

		const { container } = renderPair({
			group: { onResizeStart, onSizesChange },
			a: { defaultSize: 50 },
			b: { defaultSize: 50 },
		})

		measurePanels(container, 200)

		const handle = getSlot(container, 'resizable-handle')

		const finger = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 }

		// A swipe along the y axis is the pan of the page: it sets no size.
		fireEvent.pointerDown(handle, { ...finger, clientX: 100, clientY: 0 })

		fireEvent.pointerMove(handle, { ...finger, clientX: 104, clientY: 30 })

		fireEvent.pointerMove(handle, { ...finger, clientX: 140, clientY: 32 })

		fireEvent.pointerUp(handle, { ...finger, clientX: 140, clientY: 32 })

		expect(onResizeStart).not.toHaveBeenCalled()

		expect(handle).toHaveAttribute('aria-valuenow', '50')

		// A swipe along the x axis drags, and the handle follows the finger from its press.
		fireEvent.pointerDown(handle, { ...finger, clientX: 100, clientY: 0 })

		fireEvent.pointerMove(handle, { ...finger, clientX: 106, clientY: 0 })

		expect(handle).not.toHaveAttribute('data-dragging')

		fireEvent.pointerMove(handle, { ...finger, clientX: 120, clientY: 4 })

		expect(onResizeStart).toHaveBeenCalledExactlyOnceWith(0)

		expect(handle).toHaveAttribute('data-dragging')

		fireEvent.pointerUp(handle, { ...finger, clientX: 120, clientY: 4 })

		expect(handle).not.toHaveAttribute('data-dragging')

		expect(onSizesChange).toHaveBeenLastCalledWith([60, 40])
	})
})
