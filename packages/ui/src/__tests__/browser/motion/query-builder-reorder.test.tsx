import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { QueryField, QueryGroup, QueryNode, QueryRule } from '../../../modules/query'
import { QueryBuilder, createGroup } from '../../../modules/query'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { allBySlot, fireEvent, frames, getSlot, present, renderUI, screen } from '../../helpers'
import { drag } from '../helpers/drag'

/**
 * The pointer drag of the query builder over Motion's `Reorder`. Rides the real
 * browser and the real Motion, because the claim needs a real pointer drag and
 * real layout measures.
 */
describe('QueryBuilder pointer reorder (real browser)', () => {
	const fields: QueryField[] = [{ name: 'name', label: 'Name', type: 'text' }]

	const rule = (id: string, combinator: 'and' | 'or' = 'and'): QueryRule => ({
		id,
		type: 'rule',
		combinator,
		field: 'name',
		operator: 'contains',
		value: id,
	})

	const flat = () => createGroup('and', [rule('a'), rule('b', 'or'), rule('c')])

	/** A nested group `g` with two rules, then two rules of the root. */
	const nested = (): QueryGroup =>
		createGroup('and', [
			{ ...createGroup('or', [rule('x'), rule('y')]), id: 'g' },
			rule('b', 'or'),
			rule('c'),
		])

	function Harness({
		initial,
		onValueChange,
		reduced = false,
	}: {
		initial: () => QueryGroup
		onValueChange: (value: QueryGroup) => void
		reduced?: boolean
	}) {
		const [query, setQuery] = useState(initial)

		return (
			<ReducedMotionContext value={createFixedStore(reduced)}>
				<QueryBuilder
					fields={fields}
					value={query}
					onValueChange={(next) => {
						onValueChange(next)

						setQuery(next)
					}}
					reorder
				/>
			</ReducedMotionContext>
		)
	}

	const ids = (nodes: QueryNode[]) => nodes.map((node) => node.id)

	/** The node ids of the root group, in the order of the DOM. */
	const rootOrder = (container: HTMLElement) => {
		const list = getSlot(container, 'query-sortable-list')

		return [...list.children].flatMap((child) =>
			child instanceof HTMLElement && child.dataset.slot === 'query-sortable'
				? [child.dataset.nodeId]
				: [],
		)
	}

	const sortable = (container: HTMLElement, id: string) =>
		container.querySelector<HTMLElement>(`[data-slot="query-sortable"][data-node-id="${id}"]`)

	/**
	 * Presses `grip` and moves the pointer down by `distance`, in `steps` steps.
	 * Each step waits for two frames.
	 */
	const dragDown = (
		grip: HTMLElement,
		distance: number,
		steps: number,
		init?: PointerEventInit,
	) => {
		const box = grip.getBoundingClientRect()

		const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 }

		const path = Array.from({ length: steps }, (_, index) => ({
			x: from.x,
			y: from.y + ((index + 1) * distance) / steps,
		}))

		return drag(grip, from, path, init)
	}

	const grip = (name: string) => screen.getByRole('button', { name: `Reorder ${name}` })

	/**
	 * Presses the grip of `gripName` and moves the pointer down past the node
	 * `nextId`, by one and a half of its height, in six steps. The pointer stays
	 * down.
	 */
	const dragPast = (
		container: HTMLElement,
		gripName: string,
		nextId: string,
		init?: PointerEventInit,
	) => {
		const next = sortable(container, nextId)

		if (!next) throw new Error('expected nodes')

		return dragDown(grip(gripName), next.getBoundingClientRect().height * 1.5, 6, init)
	}

	it('moves the nodes during the drag and commits the move once, on the drop', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={flat} onValueChange={onValueChange} />)

		const first = sortable(container, 'a')

		if (!first) throw new Error('expected nodes')

		const held = await dragPast(container, 'Name contains a', 'b')

		await expect.poll(() => first.hasAttribute('data-dragging')).toBe(true)

		await expect.poll(() => rootOrder(container)).toEqual(['b', 'a', 'c'])

		// The separators leave the flow and the view, and the nodes close their places.
		expect(getSlot(container, 'query-sortable-list')).toHaveAttribute('data-sorting')

		const separator = present(
			getSlot(container, 'query-sortable-list').querySelector<HTMLElement>(
				':scope > div:not([data-slot])',
			),
			'separator',
		)

		expect(getComputedStyle(separator).position).toBe('absolute')

		expect(getComputedStyle(separator).visibility).toBe('hidden')

		expect(onValueChange).not.toHaveBeenCalled()

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const next: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(next.children)).toEqual(['b', 'a', 'c'])

		// The combinators keep their positions: OR still joins positions 1 and 2.
		expect(next.children.map((child) => child.combinator)).toEqual(['and', 'or', 'and'])

		await expect.poll(() => first.hasAttribute('data-dragging')).toBe(false)

		// The separators take their places again.
		const settled = present(
			getSlot(container, 'query-sortable-list').querySelector<HTMLElement>(
				':scope > div:not([data-slot])',
			),
			'separator',
		)

		expect(getComputedStyle(settled).position).toBe('static')

		expect(getComputedStyle(settled).visibility).toBe('visible')

		expect(screen.getByText('Dropped Name contains a, position 2 of 3.')).toBeInTheDocument()
	})

	// On macOS a Ctrl-click is the secondary click. Motion lets it start a drag,
	// and the context menu can take the release, so the grip refuses it.
	it('starts no drag from a Ctrl-click on the grip', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={flat} onValueChange={onValueChange} />)

		const first = sortable(container, 'a')

		if (!first) throw new Error('expected nodes')

		const held = await dragPast(container, 'Name contains a', 'b', { ctrlKey: true })

		await frames()

		expect(first).not.toHaveAttribute('data-dragging')

		expect(rootOrder(container)).toEqual(['a', 'b', 'c'])

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('puts the nodes back and commits nothing when Escape cancels the drag', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={flat} onValueChange={onValueChange} />)

		const held = await dragPast(container, 'Name contains a', 'b')

		await expect.poll(() => rootOrder(container)).toEqual(['b', 'a', 'c'])

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

		await expect.poll(() => rootOrder(container)).toEqual(['a', 'b', 'c'])

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()

		await expect
			.poll(() => screen.queryByText('Returned Name contains a to position 1 of 3.'))
			.toBeInTheDocument()
	})

	// Motion routes a pointercancel to the handler of a pointerup. The browser
	// ended the gesture, such as on a system interruption on a touch device, so
	// the user dropped nothing.
	it('puts the nodes back and commits nothing when a pointercancel ends the drag', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={flat} onValueChange={onValueChange} />)

		const held = await dragPast(container, 'Name contains a', 'b')

		await expect.poll(() => rootOrder(container)).toEqual(['b', 'a', 'c'])

		fireEvent.pointerCancel(grip('Name contains a'), { isPrimary: true })

		await expect.poll(() => rootOrder(container)).toEqual(['a', 'b', 'c'])

		await expect
			.poll(() => screen.queryByText('Returned Name contains a to position 1 of 3.'))
			.toBeInTheDocument()

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	// The release animation of a drag goes from the pointer to the slot outside
	// the transition of the item, so the item states its own `dragTransition`.
	it('puts the dropped node in its slot at once under reduced motion', async () => {
		const { container } = renderUI(<Harness initial={flat} onValueChange={() => {}} reduced />)

		const first = sortable(container, 'a')

		if (!first) throw new Error('expected nodes')

		const held = await dragPast(container, 'Name contains a', 'b')

		await expect.poll(() => rootOrder(container)).toEqual(['b', 'a', 'c'])

		expect(getComputedStyle(first).transform).not.toBe('none')

		await held.release()

		await frames()

		expect(getComputedStyle(first).transform).toBe('none')
	})

	// The open risk of the move: a nested group is a `Reorder.Group` of its own
	// inside an item of its parent. Its items take layout animations, and they
	// must ride the transform of the parent item, not lag behind it.
	it('carries a nested group with its rules as one node', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const group = sortable(container, 'g')

		const inner = sortable(container, 'x')

		if (!group || !inner) throw new Error('expected nodes')

		const offset = () => inner.getBoundingClientRect().top - group.getBoundingClientRect().top

		const rest = offset()

		const start = group.getBoundingClientRect().top

		const held = await dragPast(container, 'condition group', 'b')

		await expect.poll(() => rootOrder(container)).toEqual(['b', 'g', 'c'])

		// The group moved, and its rule moved with it.
		expect(group.getBoundingClientRect().top).toBeGreaterThan(start)

		await expect.poll(offset).toBeCloseTo(rest, 0)

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		expect(ids(onValueChange.mock.calls[0]?.[0].children)).toEqual(['b', 'g', 'c'])

		// The layout animation of the drop settles with the rule still in place
		// inside its group.
		await expect.poll(offset).toBeCloseTo(rest, 0)

		expect(allBySlot(group, 'query-sortable').map((node) => node.dataset.nodeId)).toEqual([
			'x',
			'y',
		])
	})

	it('moves a rule only among its siblings in a nested group', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const held = await dragPast(container, 'Name contains x', 'y')

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const value: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(value.children)).toEqual(['g', 'b', 'c'])

		expect(ids((value.children[0] as QueryGroup).children)).toEqual(['y', 'x'])
	})

	/**
	 * Presses `grip` and moves the pointer straight to the height `y`, in twelve
	 * steps. The path can cross a nested group, and the cases read what the drag
	 * does over that group, so the path keeps its twelve steps.
	 */
	const dragTo = (grip: HTMLElement, y: number) => {
		const box = grip.getBoundingClientRect()

		return dragDown(grip, y - (box.top + box.height / 2), 12)
	}

	const box = (container: HTMLElement, id: string) => {
		const node = sortable(container, id)

		if (!node) throw new Error(`expected node ${id}`)

		return node.getBoundingClientRect()
	}

	const getGroup = (container: HTMLElement, id: string) =>
		container.querySelector<HTMLElement>(`[data-slot="query-group"][data-group-id="${id}"]`)

	it('drops a rule of the root into a nested group, at the height of the pointer', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const x = box(container, 'x')

		const y = box(container, 'y')

		// Between the middles of x and y: the place after x.
		const held = await dragTo(grip('Name contains c'), (x.bottom + y.top) / 2)

		const g = getGroup(container, 'g')

		await expect.poll(() => g?.hasAttribute('data-over')).toBe(true)

		expect(sortable(container, 'x')).toHaveAttribute('data-drop', 'after')

		expect(onValueChange).not.toHaveBeenCalled()

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const value: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(value.children)).toEqual(['g', 'b'])

		const inner = value.children[0] as QueryGroup

		expect(ids(inner.children)).toEqual(['x', 'c', 'y'])

		// c takes the combinator of y, the node that it displaces.
		expect(inner.children.map((child) => child.combinator)).toEqual(['and', 'and', 'and'])

		expect(
			screen.getByText('Dropped Name contains c, position 2 of 3 in condition group.'),
		).toBeInTheDocument()

		await expect.poll(() => getGroup(container, 'g')?.hasAttribute('data-over')).toBe(false)

		expect(container.querySelector('[data-drop]')).toBeNull()
	})

	it('drops a rule of a nested group into the root, below the group', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const b = box(container, 'b')

		const c = box(container, 'c')

		// Between the middles of b and c: the place after b.
		const held = await dragTo(grip('Name contains x'), (b.bottom + c.top) / 2)

		await expect.poll(() => sortable(container, 'b')?.dataset.drop).toBe('after')

		// The root is the whole builder, so only the line shows the drop.
		expect(getGroup(container, 'g')).not.toHaveAttribute('data-over')

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const value: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(value.children)).toEqual(['g', 'b', 'x', 'c'])

		expect(ids((value.children[0] as QueryGroup).children)).toEqual(['y'])

		expect(
			screen.getByText('Dropped Name contains x, position 3 of 4 in the query.'),
		).toBeInTheDocument()
	})

	it('commits nothing when Escape cancels a drag over another group', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const x = box(container, 'x')

		const held = await dragTo(grip('Name contains c'), x.top + x.height / 2 + 1)

		await expect.poll(() => getGroup(container, 'g')?.hasAttribute('data-over')).toBe(true)

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

		await expect.poll(() => getGroup(container, 'g')?.hasAttribute('data-over')).toBe(false)

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()

		expect(rootOrder(container)).toEqual(['g', 'b', 'c'])
	})

	// Over another group the nodes of the group of the dragged node hold still.
	// Without the hold, the dragged node passed the group under the pointer in
	// the draft, and the group moved away from the pointer.
	it('holds the group under the pointer still while the drag is over it', async () => {
		const { container } = renderUI(<Harness initial={nested} onValueChange={() => {}} />)

		const g = box(container, 'g')

		const handle = grip('Name contains c')

		const start = handle.getBoundingClientRect()

		const from = { x: start.left + start.width / 2, y: start.top + start.height / 2 }

		// Up into the bottom of g, then up through g to its top.
		const path = Array.from({ length: 24 }, (_, index) => ({
			x: from.x,
			y:
				index < 12
					? from.y + ((index + 1) * (g.bottom - 4 - from.y)) / 12
					: g.bottom - 4 - ((index - 11) * (g.height - 8)) / 12,
		}))

		const held = await drag(handle, from, path)

		await expect.poll(() => getGroup(container, 'g')?.hasAttribute('data-over')).toBe(true)

		await frames()

		expect(rootOrder(container)[0]).toBe('g')

		expect(box(container, 'g').top).toBeCloseTo(g.top, 0)

		await held.release()
	})

	// Over another group the draft takes no move, and Motion makes no move while
	// its last one waits for new values. So back over its own group the draft
	// must take new values, or the nodes stop moving for the rest of the drag.
	it('moves the nodes again after the drag leaves another group', async () => {
		const onValueChange = vi.fn()

		const initial = (): QueryGroup =>
			createGroup('and', [
				rule('a'),
				{ ...createGroup('or', [rule('x'), rule('y')]), id: 'g' },
				rule('b', 'or'),
			])

		const { container } = renderUI(<Harness initial={initial} onValueChange={onValueChange} />)

		const b = box(container, 'b')

		// Down through g, and on to the bottom of b.
		const held = await dragTo(grip('Name contains a'), b.bottom - 2)

		await expect.poll(() => rootOrder(container)).toEqual(['g', 'b', 'a'])

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		expect(ids(onValueChange.mock.calls[0]?.[0].children)).toEqual(['g', 'b', 'a'])
	})

	// Motion makes each `Reorder.Item` a Tab stop, with Space and the arrows to
	// move it, but the item has no role and its moves are not announced. The grip
	// is the one keyboard handle of a node, so the item is not a stop.
	it('puts each grip, and no node around it, in the Tab order', async () => {
		renderUI(
			<>
				<button type="button">Before</button>
				<Harness initial={nested} onValueChange={() => {}} />
				<button type="button">After</button>
			</>,
		)

		screen.getByRole('button', { name: 'Before' }).focus()

		const stops: Element[] = []

		for (let step = 0; step < 50; step += 1) {
			await userEvent.tab()

			const focused = present(document.activeElement, 'focused element')

			if (focused === screen.getByRole('button', { name: 'After' })) break

			stops.push(focused)
		}

		expect(stops[0]).toBe(grip('condition group'))

		expect(stops).toContain(grip('Name contains x'))

		expect(stops.filter((stop) => stop.matches('[data-slot="query-sortable"]'))).toEqual([])
	})

	// Motion writes an inline z-index on each `Reorder.Item`, 1 while x or y is
	// not 0 and `unset` at rest. A keyboard move is a layout animation with x and
	// y at 0, so the inline value took the raise off the held node, and the
	// neighbor that it passed painted over it.
	it('keeps the held node over the node that it passes during a keyboard move', async () => {
		const { container } = renderUI(<Harness initial={flat} onValueChange={() => {}} />)

		const held = sortable(container, 'b')

		if (!held) throw new Error('expected nodes')

		grip('Name contains b').focus()

		await userEvent.keyboard(' ')

		await expect.poll(() => held.hasAttribute('data-dragging')).toBe(true)

		expect(getComputedStyle(held).zIndex).toBe('10')

		await userEvent.keyboard('{ArrowUp}')

		await expect.poll(() => rootOrder(container)).toEqual(['b', 'a', 'c'])

		// Each frame of the move: the point at the center of the held node hits the held node.
		let moving = 0

		while (getComputedStyle(held).transform !== 'none') {
			moving += 1

			expect(getComputedStyle(held).zIndex).toBe('10')

			const box = held.getBoundingClientRect()

			const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)

			expect(held.contains(top)).toBe(true)

			await frames()
		}

		expect(moving).toBeGreaterThan(0)

		await userEvent.keyboard('{Escape}')
	})
})
