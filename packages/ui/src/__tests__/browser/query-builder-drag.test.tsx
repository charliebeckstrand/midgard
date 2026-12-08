import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { QueryField, QueryGroup, QueryNode, QueryRule } from '../../modules/query'
import { QueryBuilder, createGroup } from '../../modules/query'
import { fireEvent, frames, getSlot, present, renderUI, screen } from '../helpers'
import { drag } from './helpers/drag'

/**
 * The pointer drag of the query builder over dnd-kit. Rides the real browser,
 * because the claim needs a real pointer drag and real layout measures.
 */
describe('QueryBuilder pointer drag (real browser)', () => {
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
	}: {
		initial: () => QueryGroup
		onValueChange: (value: QueryGroup) => void
	}) {
		const [query, setQuery] = useState(initial)

		return (
			<QueryBuilder
				fields={fields}
				value={query}
				onValueChange={(next) => {
					onValueChange(next)

					setQuery(next)
				}}
				reorder
			/>
		)
	}

	const ids = (nodes: QueryNode[]) => nodes.map((node) => node.id)

	const sortable = (container: HTMLElement, id: string) =>
		present(
			container.querySelector<HTMLElement>(`[data-slot="query-sortable"][data-node-id="${id}"]`),
			`node ${id}`,
		)

	const getGroup = (container: HTMLElement, id: string) =>
		present(
			container.querySelector<HTMLElement>(`[data-slot="query-group"][data-group-id="${id}"]`),
			`group ${id}`,
		)

	/** The ids of the nodes of the group `id`, in the order of the DOM. */
	const groupOrder = (container: HTMLElement, id: string) => {
		const group = getGroup(container, id)

		return [...group.querySelectorAll<HTMLElement>('[data-slot="query-sortable"]')]
			.filter((node) => node.parentElement?.closest('[data-slot="query-group"]') === group)
			.map((node) => node.dataset.nodeId)
	}

	const grip = (name: string) => screen.getByRole('button', { name: `Reorder ${name}` })

	/**
	 * Presses `handle` and moves the pointer straight to the height `y`, in
	 * twelve steps. Each step waits for two frames. The pointer stays down.
	 */
	const dragTo = (handle: HTMLElement, y: number, init?: PointerEventInit) => {
		const box = handle.getBoundingClientRect()

		const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 }

		const path = Array.from({ length: 12 }, (_, index) => ({
			x: from.x,
			y: from.y + ((index + 1) * (y - from.y)) / 12,
		}))

		return drag(handle, from, path, init)
	}

	const bottom = (container: HTMLElement, id: string) =>
		sortable(container, id).getBoundingClientRect().bottom

	it('shows the node as a gap with its copy under the pointer, and commits once on the drop', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={flat} onValueChange={onValueChange} />)

		const held = await dragTo(grip('Name contains a'), bottom(container, 'b') - 2)

		await expect.poll(() => sortable(container, 'a').hasAttribute('data-placeholder')).toBe(true)

		const copy = getSlot(document, 'query-drag-copy')

		// The copy is a held node with no ids, out of the accessibility tree.
		expect(copy).toHaveAttribute('inert')

		expect(copy.firstElementChild).toHaveAttribute('data-dragging')

		expect(copy.querySelector('[id]')).toBeNull()

		expect(onValueChange).not.toHaveBeenCalled()

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const next: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(next.children)).toEqual(['b', 'a', 'c'])

		// The combinators keep their positions: OR still joins positions 1 and 2.
		expect(next.children.map((child) => child.combinator)).toEqual(['and', 'or', 'and'])

		await expect.poll(() => document.querySelector('[data-slot="query-drag-copy"]')).toBeNull()

		expect(sortable(container, 'a')).not.toHaveAttribute('data-placeholder')

		await expect
			.poll(() => screen.queryByText(/^Dropped Name contains a, position 2 of 3/))
			.toBeInTheDocument()
	})

	// On macOS a Ctrl-click is the secondary click, so the grip refuses it.
	it('starts no drag from a Ctrl-click on the grip', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={flat} onValueChange={onValueChange} />)

		const held = await dragTo(grip('Name contains a'), bottom(container, 'b') - 2, {
			ctrlKey: true,
		})

		await frames()

		expect(sortable(container, 'a')).not.toHaveAttribute('data-placeholder')

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('commits nothing when Escape cancels the drag', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={flat} onValueChange={onValueChange} />)

		const held = await dragTo(grip('Name contains a'), bottom(container, 'b') - 2)

		await expect.poll(() => sortable(container, 'a').hasAttribute('data-placeholder')).toBe(true)

		document.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
		)

		await expect.poll(() => sortable(container, 'a').hasAttribute('data-placeholder')).toBe(false)

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()

		await expect
			.poll(() => screen.queryByText(/^Returned Name contains a to position 1 of 3/))
			.toBeInTheDocument()
	})

	// The browser ended the gesture, such as on a system interruption on a touch
	// device, so the user dropped nothing.
	it('commits nothing when a pointercancel ends the drag', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={flat} onValueChange={onValueChange} />)

		const held = await dragTo(grip('Name contains a'), bottom(container, 'b') - 2)

		await expect.poll(() => sortable(container, 'a').hasAttribute('data-placeholder')).toBe(true)

		fireEvent.pointerCancel(document, { isPrimary: true })

		await expect.poll(() => sortable(container, 'a').hasAttribute('data-placeholder')).toBe(false)

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('carries a nested group with its rules as one node', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const held = await dragTo(grip('condition group'), bottom(container, 'b') - 2)

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const value: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(value.children)).toEqual(['b', 'g', 'c'])

		expect(ids((value.children[1] as QueryGroup).children)).toEqual(['x', 'y'])
	})

	it('moves a rule among its siblings in a nested group', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const held = await dragTo(grip('Name contains x'), bottom(container, 'y') - 2)

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const value: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(value.children)).toEqual(['g', 'b', 'c'])

		expect(ids((value.children[0] as QueryGroup).children)).toEqual(['y', 'x'])
	})

	it('moves a rule of the root into a nested group at the height of the pointer, and commits on the drop', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const x = sortable(container, 'x').getBoundingClientRect()

		const y = sortable(container, 'y').getBoundingClientRect()

		// Nearer the middle of y than of x: the slot of y.
		const held = await dragTo(grip('Name contains c'), (x.bottom + y.top) / 2 + y.height / 4)

		// The preview moves c into g, and g shows the drop.
		await expect.poll(() => groupOrder(container, 'g')).toEqual(['x', 'c', 'y'])

		expect(getGroup(container, 'g')).toHaveAttribute('data-over')

		// The copy takes the width of the node in g, which is narrower than at the start.
		await expect
			.poll(() => getSlot(document, 'query-drag-copy').getBoundingClientRect().width)
			.toBe(sortable(container, 'c').getBoundingClientRect().width)

		expect(onValueChange).not.toHaveBeenCalled()

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const value: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(value.children)).toEqual(['g', 'b'])

		const inner = value.children[0] as QueryGroup

		expect(ids(inner.children)).toEqual(['x', 'c', 'y'])

		// c takes the combinator of y, the node that it displaces.
		expect(inner.children.map((child) => child.combinator)).toEqual(['and', 'and', 'and'])

		await expect.poll(() => getGroup(container, 'g').hasAttribute('data-over')).toBe(false)

		await expect
			.poll(() =>
				screen.queryByText(/^Dropped Name contains c, position 2 of 3 in condition group/),
			)
			.toBeInTheDocument()
	})

	it('moves a rule of a nested group into the root, below the group', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const held = await dragTo(grip('Name contains x'), bottom(container, 'b') - 2)

		await expect.poll(() => groupOrder(container, 'g')).toEqual(['y'])

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const value: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(value.children)).toEqual(['g', 'b', 'x', 'c'])

		expect(ids((value.children[0] as QueryGroup).children)).toEqual(['y'])
	})

	// The rule enters the group on the way, and the group and the builder then
	// grow by its height. A pointer below the grown builder takes the rule out
	// again, to the end of the root.
	it('moves a rule of the root past the nested group at the end, with the pointer below the builder', async () => {
		const onValueChange = vi.fn()

		const initial = (): QueryGroup =>
			createGroup('and', [rule('a'), { ...createGroup('or', [rule('x'), rule('y')]), id: 'g' }])

		const { container } = renderUI(<Harness initial={initial} onValueChange={onValueChange} />)

		const builder = getSlot(container, 'query-builder').getBoundingClientRect()

		const a = sortable(container, 'a').getBoundingClientRect()

		const held = await dragTo(grip('Name contains a'), builder.bottom + a.height * 2)

		await held.release()

		await expect.poll(() => onValueChange.mock.calls.length).toBe(1)

		const value: QueryGroup = onValueChange.mock.calls[0]?.[0]

		expect(ids(value.children)).toEqual(['g', 'a'])
	})

	it('puts the node back and commits nothing when Escape cancels a drag over another group', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const x = sortable(container, 'x').getBoundingClientRect()

		const held = await dragTo(grip('Name contains c'), x.top + x.height / 2 + 1)

		await expect.poll(() => getGroup(container, 'g').hasAttribute('data-over')).toBe(true)

		document.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
		)

		await expect.poll(() => getGroup(container, 'g').hasAttribute('data-over')).toBe(false)

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()

		expect(groupOrder(container, 'g')).toEqual(['x', 'y'])
	})

	it('does not move a group into itself', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<Harness initial={nested} onValueChange={onValueChange} />)

		const held = await dragTo(grip('condition group'), bottom(container, 'x') - 2)

		await frames()

		expect(groupOrder(container, 'g')).toEqual(['x', 'y'])

		await held.release()

		expect(onValueChange).not.toHaveBeenCalled()
	})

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
})
