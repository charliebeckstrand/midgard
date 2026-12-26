import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { ListProps } from '../../components/list'
import { List, ListHandle, ListItem } from '../../components/list'
import { allBySlot, fireEvent, frames, getSlot, renderUI } from '../helpers'
import { drag } from './helpers/drag'
import { holdRootClass } from './helpers/root-state'
import { budget } from './helpers/wall-clock'

/**
 * The pointer drag of a reorderable List over dnd-kit. Rides the real browser,
 * because the claim needs a real pointer drag and real layout measures.
 */
describe('List pointer reorder (real browser)', () => {
	type Item = { id: string; label: string }

	const items: Item[] = [
		{ id: 'a', label: 'Alpha' },
		{ id: 'b', label: 'Bravo' },
		{ id: 'c', label: 'Charlie' },
	]

	/**
	 * Presses the grip of `row` and moves the pointer down by `distance`, in
	 * six steps. A negative distance moves it up.
	 */
	const dragBy = (row: HTMLElement, distance: number, init?: PointerEventInit) => {
		const handle = getSlot(row, 'list-handle')

		const box = handle.getBoundingClientRect()

		const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 }

		const path = Array.from({ length: 6 }, (_, index) => ({
			x: from.x,
			y: from.y + ((index + 1) * distance) / 6,
		}))

		return drag(handle, from, path, init)
	}

	/**
	 * The keys of the rows of `list` in the order that the page shows them. During
	 * a drag, a transform moves each row, and the DOM keeps the order of the
	 * last commit.
	 */
	const shownOrder = (list: HTMLElement) =>
		allBySlot(list, 'list-item')
			.map((row) => ({ id: row.dataset.itemId, box: row.getBoundingClientRect() }))
			.sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left)
			.map((row) => row.id)

	/** Presses the grip of `row` and moves the pointer down past the next row. */
	const dragDown = (row: HTMLElement, next: HTMLElement, init?: PointerEventInit) =>
		dragBy(row, next.getBoundingClientRect().height * 1.3, init)

	/**
	 * Renders a reorderable List of `items`, and gives the list and its first two
	 * rows.
	 */
	const renderList = ({
		onReorder = () => {},
		href = false,
		variant,
	}: {
		onReorder?: (next: Item[]) => void
		href?: boolean
		variant?: ListProps<Item>['variant']
	} = {}) => {
		const { container } = renderUI(
			<List items={items} getKey={(item) => item.id} onReorder={onReorder} variant={variant}>
				{(item) => <ListItem href={href ? `#${item.id}` : undefined}>{item.label}</ListItem>}
			</List>,
		)

		const list = getSlot(container, 'list')

		const [first, second] = allBySlot(list, 'list-item')

		if (!first || !second) throw new Error('expected rows')

		return { container, list, first, second }
	}

	it('drags a row past the next one and reports the order once, on the drop', async () => {
		const onReorder = vi.fn()

		const { list, first, second } = renderList({ onReorder })

		const held = await dragDown(first, second)

		await expect.poll(() => first.hasAttribute('data-dragging')).toBe(true)

		await expect.poll(() => shownOrder(list)).toEqual(['b', 'a', 'c'])

		expect(onReorder).not.toHaveBeenCalled()

		await held.release()

		await expect.poll(() => onReorder.mock.calls.length).toBe(1)

		expect(onReorder.mock.calls[0]?.[0].map((item: Item) => item.id)).toEqual(['b', 'a', 'c'])

		expect(onReorder.mock.calls[0]?.[1]).toEqual({ key: 'a', from: 0, to: 1 })

		expect(first.getAttribute('aria-describedby')).toBeTruthy()
	})

	it('brackets a pointer drag with onReorderStart and onReorderEnd, after the drop', async () => {
		const log: string[] = []

		const { container } = renderUI(
			<List
				items={items}
				getKey={(item) => item.id}
				onReorder={(_next, { key }) => log.push(`reorder ${key}`)}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
			>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		const [first, second] = allBySlot(getSlot(container, 'list'), 'list-item')

		if (!first || !second) throw new Error('expected rows')

		const held = await dragDown(first, second)

		await expect.poll(() => log).toEqual(['start a'])

		await held.release()

		await expect.poll(() => log).toEqual(['start a', 'reorder a', 'end a'])
	})

	it('ends the bracket of a pointer drag that Escape cancels, with no reorder', async () => {
		const log: string[] = []

		const { container } = renderUI(
			<List
				items={items}
				getKey={(item) => item.id}
				onReorder={(_next, { key }) => log.push(`reorder ${key}`)}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
			>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		const [first, second] = allBySlot(getSlot(container, 'list'), 'list-item')

		if (!first || !second) throw new Error('expected rows')

		const held = await dragDown(first, second)

		await expect.poll(() => log).toEqual(['start a'])

		document.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
		)

		await expect.poll(() => log).toEqual(['start a', 'end a'])

		await held.release()

		expect(log).toEqual(['start a', 'end a'])
	})

	// On macOS a Ctrl-click is the secondary click. The context menu can take the
	// release and leave the drag live, so the grip refuses it.
	it('starts no drag from a Ctrl-click on the grip', async () => {
		const onReorder = vi.fn()

		const { list, first, second } = renderList({ onReorder })

		const held = await dragDown(first, second, { ctrlKey: true })

		await frames()

		expect(first).not.toHaveAttribute('data-dragging')

		expect(allBySlot(list, 'list-item').map((row) => row.dataset.itemId)).toEqual(['a', 'b', 'c'])

		await held.release()

		expect(onReorder).not.toHaveBeenCalled()
	})

	// The drop maps keys back to items. Each item must reach `onReorder` whole,
	// also when the item is an array, such as an `Object.entries` tuple.
	it('reports each tuple item whole on the drop', async () => {
		const onReorder = vi.fn()

		const entries = Object.entries({ a: 'Alpha', b: 'Bravo', c: 'Charlie' })

		const { container } = renderUI(
			<List items={entries} getKey={([key]) => key} onReorder={onReorder}>
				{([, label]) => <ListItem>{label}</ListItem>}
			</List>,
		)

		const list = getSlot(container, 'list')

		const [first, second] = allBySlot(list, 'list-item')

		if (!first || !second) throw new Error('expected rows')

		const held = await dragDown(first, second)

		await expect.poll(() => shownOrder(list)).toEqual(['b', 'a', 'c'])

		await held.release()

		await expect.poll(() => onReorder.mock.calls.length).toBe(1)

		expect(onReorder.mock.calls[0]?.[0]).toEqual([
			['b', 'Bravo'],
			['a', 'Alpha'],
			['c', 'Charlie'],
		])
	})
	it('puts the rows back and reports nothing when Escape cancels the drag', async () => {
		const onReorder = vi.fn()

		const { list, first, second } = renderList({ onReorder })

		const held = await dragDown(first, second)

		await expect.poll(() => shownOrder(list)).toEqual(['b', 'a', 'c'])

		document.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
		)

		await expect.poll(() => shownOrder(list)).toEqual(['a', 'b', 'c'])

		await expect.poll(() => first.hasAttribute('data-dragging')).toBe(false)

		await held.release()

		expect(onReorder).not.toHaveBeenCalled()
	})

	// The browser ended the gesture, so the user dropped nothing.
	it('puts the rows back and reports nothing when a pointercancel ends the drag', async () => {
		const onReorder = vi.fn()

		const { list, first, second } = renderList({ onReorder })

		const held = await dragDown(first, second)

		await expect.poll(() => shownOrder(list)).toEqual(['b', 'a', 'c'])

		fireEvent.pointerCancel(getSlot(first, 'list-handle'), { isPrimary: true })

		await expect.poll(() => shownOrder(list)).toEqual(['a', 'b', 'c'])

		await held.release()

		expect(onReorder).not.toHaveBeenCalled()
	})

	// A list that turns disabled during a drag, such as a list of a form that
	// starts to save, ends the drag as a cancel at its drop.
	it('reports nothing when the list turns disabled during the drag', async () => {
		const onReorder = vi.fn()

		const view = (disabled: boolean) => (
			<List items={items} getKey={(item) => item.id} onReorder={onReorder} disabled={disabled}>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>
		)

		const { container, rerender } = renderUI(view(false))

		const list = getSlot(container, 'list')

		const [first, second] = allBySlot(list, 'list-item')

		if (!first || !second) throw new Error('expected rows')

		const held = await dragDown(first, second)

		await expect.poll(() => shownOrder(list)).toEqual(['b', 'a', 'c'])

		rerender(view(true))

		await frames()

		await held.release()

		// The rows glide back, so the page shows the moved order until they pass
		// each other.
		await expect.poll(() => shownOrder(list)).toEqual(['a', 'b', 'c'])

		expect(onReorder).not.toHaveBeenCalled()
	})

	// The consumer handler of the grip runs first, and dnd-kit starts no drag
	// from a press whose default is prevented.
	it('starts no drag from a grip press that the consumer prevents', async () => {
		const onReorder = vi.fn()

		const { container } = renderUI(
			<List items={items} getKey={(item) => item.id} onReorder={onReorder} handle={false}>
				{(item) => (
					<ListItem prefix={<ListHandle onPointerDown={(event) => event.preventDefault()} />}>
						{item.label}
					</ListItem>
				)}
			</List>,
		)

		const list = getSlot(container, 'list')

		const [first, second] = allBySlot(list, 'list-item')

		if (!first || !second) throw new Error('expected rows')

		const held = await dragDown(first, second)

		await frames()

		expect(first).not.toHaveAttribute('data-dragging')

		expect(shownOrder(list)).toEqual(['a', 'b', 'c'])

		await held.release()

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('marks the dragged row and its handle with data-dragging, and presses only the handle', async () => {
		const { first, second } = renderList({ href: true })

		const held = await dragDown(first, second)

		await expect.poll(() => first.hasAttribute('data-dragging')).toBe(true)

		expect(getSlot(first, 'list-handle')).toHaveAttribute('data-dragging')

		expect(second).not.toHaveAttribute('data-dragging')

		// The handle is a button, so its pressed state tells AT of the hold.
		expect([...document.querySelectorAll('[aria-pressed]')]).toEqual([
			getSlot(first, 'list-handle'),
		])

		await held.release()

		await expect.poll(() => first.hasAttribute('data-dragging')).toBe(false)
	})

	// A drag moves the row and changes nothing else about how it looks, in every
	// variant. Before, the dragged row took an opaque fill that covered the row
	// under it.
	it.each(['separated', 'outline', 'plain', 'solid', 'bare'] as const)(
		'keeps the classes and the fill of a dragged %s row',
		async (variant) => {
			const { first, second } = renderList({ variant })

			const rest = { className: first.className, fill: getComputedStyle(first).backgroundColor }

			const held = await dragDown(first, second)

			await expect.poll(() => first.hasAttribute('data-dragging')).toBe(true)

			expect(first.className).toBe(rest.className)

			expect(getComputedStyle(first).backgroundColor).toBe(rest.fill)

			await held.release()
		},
	)

	// A glass panel is the containing block of a fixed descendant. The dragged row
	// moves itself by a transform, not through a fixed picture, so it stays under
	// the pointer inside such a panel.
	it('keeps the dragged row under the pointer inside a glass panel', async () => {
		const { container } = renderUI(
			<div style={{ backdropFilter: 'blur(4px)', transform: 'translateY(40px)', paddingTop: 200 }}>
				<List items={items} getKey={(item) => item.id} onReorder={() => {}}>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			</div>,
		)

		const [first] = allBySlot(getSlot(container, 'list'), 'list-item')

		if (!first) throw new Error('expected rows')

		const grip = getSlot(first, 'list-handle')

		const start = first.getBoundingClientRect()

		const box = grip.getBoundingClientRect()

		const x = box.left + box.width / 2

		const y = box.top + box.height / 2

		const held = await drag(grip, { x, y }, [
			{ x, y: y + 4 },
			{ x, y: y + 8 },
			{ x, y: y + 12 },
		])

		await expect.poll(() => first.getBoundingClientRect().top).toBeCloseTo(start.top + 12, 0)

		expect(first.getBoundingClientRect().left).toBeCloseTo(start.left, 0)

		await held.release()
	})

	// The box of the list bounds the drag, so a row never goes over the content
	// around the list.
	it('holds a dragged row inside the list, past either end', async () => {
		const { container } = renderUI(
			<div style={{ paddingTop: 200, paddingBottom: 200 }}>
				<List items={items} getKey={(item) => item.id} onReorder={() => {}}>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			</div>,
		)

		const list = getSlot(container, 'list')

		const [first, , last] = allBySlot(list, 'list-item')

		if (!first || !last) throw new Error('expected rows')

		const bounds = list.getBoundingClientRect()

		const up = await dragBy(first, -150)

		await expect.poll(() => first.hasAttribute('data-dragging')).toBe(true)

		await frames()

		expect(first.getBoundingClientRect().top).toBeGreaterThanOrEqual(bounds.top - 0.5)

		await up.release()

		await expect.poll(() => first.hasAttribute('data-dragging')).toBe(false)

		const down = await dragBy(last, 150)

		await expect.poll(() => last.hasAttribute('data-dragging')).toBe(true)

		await frames()

		expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(bounds.bottom + 0.5)

		await down.release()
	})

	// A drag moves a horizontal row along the inline axis only, so a row on a
	// wrapped line was out of its reach. The row stays on one line in a rail, and
	// the rail scrolls while the dragged row is near its edge.
	it('drags a horizontal row past every other row inside a narrow parent', async () => {
		const columns = ['Todo', 'In progress', 'Review', 'Done', 'Blocked', 'Archived'].map(
			(label) => ({ id: label, label }),
		)

		const onReorder = vi.fn()

		const { container } = renderUI(
			<div style={{ width: 300 }}>
				<List
					items={columns}
					getKey={(item) => item.id}
					onReorder={onReorder}
					orientation="horizontal"
				>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			</div>,
		)

		const list = getSlot(container, 'list')

		const rows = allBySlot(list, 'list-item')

		expect(new Set(rows.map((row) => row.getBoundingClientRect().top)).size).toBe(1)

		const [first] = rows

		if (!first) throw new Error('expected rows')

		const handle = getSlot(first, 'list-handle')

		const box = handle.getBoundingClientRect()

		const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 }

		const end = getSlot(container, 'list-rail').getBoundingClientRect().right - 10

		// The pointer travels to the end of the rail.
		const path = Array.from({ length: 20 }, (_, index) => ({
			x: from.x + ((end - from.x) * (index + 1)) / 20,
			y: from.y,
		}))

		const held = await drag(handle, from, path)

		const order = () => shownOrder(list).join()

		// The order once the row gets to the end of the rail.
		const moved = ['In progress', 'Review', 'Done', 'Blocked', 'Archived', 'Todo']

		// Then it holds there with a small motion toward the edge while the rail
		// scrolls. Each move scrolls the rail, so the hold ends when the row gets to
		// the end, or at the deadline.
		const deadline = performance.now() + budget(5_000)

		for (let step = 0; order() !== moved.join() && performance.now() < deadline; step++) {
			fireEvent.pointerMove(handle, {
				isPrimary: true,
				button: 0,
				clientX: end + (step % 2),
				clientY: from.y,
			})

			await frames()
		}

		await expect.poll(() => shownOrder(list)).toEqual(moved)

		await held.release()

		await expect.poll(() => onReorder.mock.calls.length).toBe(1)

		expect(onReorder.mock.calls[0]?.[0].map((item: Item) => item.id)).toEqual([
			'In progress',
			'Review',
			'Done',
			'Blocked',
			'Archived',
			'Todo',
		])
	})

	it.each([
		['light', 'text-violet-600'],
		['dark', 'text-violet-500'],
	])('gives the focus ring of a lifted row the lift accent in %s mode', async (mode, accent) => {
		if (mode === 'dark') holdRootClass('dark')

		const { container, first } = renderList()

		// The accent is the color of a probe with the violet step.
		const probe = document.createElement('div')

		probe.className = accent

		container.append(probe)

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(first)

		await userEvent.keyboard(' ')

		await expect.poll(() => first.hasAttribute('data-lifted')).toBe(true)

		await expect
			.poll(() => getComputedStyle(first).boxShadow)
			.toContain(getComputedStyle(probe).color)
	})

	// A keyboard move keeps the focus on the row, so the browser did not scroll
	// the row into view, and a move past the edge of the rail hid the row.
	it('keeps a horizontal row in view in the rail while the keyboard moves it', async () => {
		const columns = ['Todo', 'In progress', 'Review', 'Done', 'Blocked', 'Archived'].map(
			(label) => ({ id: label, label }),
		)

		function Columns() {
			const [order, setOrder] = useState(columns)

			return (
				<div style={{ width: 300 }}>
					<List
						items={order}
						getKey={(item) => item.id}
						onReorder={setOrder}
						orientation="horizontal"
					>
						{(item) => <ListItem>{item.label}</ListItem>}
					</List>
				</div>
			)
		}

		const { container } = renderUI(<Columns />)

		const rail = getSlot(container, 'list-rail')

		const [first] = allBySlot(rail, 'list-item')

		if (!first) throw new Error('expected rows')

		// In view once the move comes to its end.
		const settledInView = () => {
			if (getComputedStyle(first).transform !== 'none') return false

			const row = first.getBoundingClientRect()

			const box = rail.getBoundingClientRect()

			return row.left >= box.left - 1 && row.right <= box.right + 1
		}

		first.focus()

		await expect.poll(() => document.activeElement).toBe(first)

		await userEvent.keyboard(' ')

		await expect.poll(() => first.hasAttribute('data-lifted')).toBe(true)

		for (let step = 0; step < columns.length - 1; step++) {
			await userEvent.keyboard('{ArrowRight}')

			await expect.poll(settledInView).toBe(true)
		}

		expect(allBySlot(rail, 'list-item').at(-1)).toBe(first)

		expect(rail.scrollLeft).toBeGreaterThan(0)

		await userEvent.keyboard('{Escape}')
	})
})
