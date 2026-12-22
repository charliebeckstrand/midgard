import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { QueryField, QueryGroup } from '../../modules/query'
import { QueryBuilder, createGroup } from '../../modules/query'
import { ControlScope } from '../../primitives/control/context'
import {
	act,
	allBySlot,
	expectAnnouncement,
	fireEvent,
	renderUI,
	screen,
	setupUser,
} from '../helpers'

const fields: QueryField[] = [{ name: 'title', label: 'Title', type: 'text' }]

const rule = (id: string) =>
	({ id, type: 'rule', field: 'title', operator: 'contains', value: id }) as const

function tree(ids: string[]): QueryGroup {
	return { ...createGroup('and', ids.map(rule)), id: 'root' }
}

describe('QueryBuilder reorder', () => {
	it('keeps the first rule mounted as its group grows to two rules and back', () => {
		const { container, rerender } = renderUI(
			<QueryBuilder fields={fields} value={tree(['r1'])} reorder />,
		)

		const [first] = allBySlot(container, 'query-rule')

		expect(allBySlot(container, 'query-reorder-handle')).toHaveLength(0)

		rerender(<QueryBuilder fields={fields} value={tree(['r1', 'r2'])} reorder />)

		expect(allBySlot(container, 'query-rule')[0]).toBe(first)

		expect(allBySlot(container, 'query-reorder-handle')).toHaveLength(2)

		// The grip is a native `<button>`, so it needs no `role`.
		for (const handle of allBySlot(container, 'query-reorder-handle')) {
			expect(handle).not.toHaveAttribute('role')
		}

		rerender(<QueryBuilder fields={fields} value={tree(['r1'])} reorder />)

		expect(allBySlot(container, 'query-rule')[0]).toBe(first)

		expect(allBySlot(container, 'query-reorder-handle')).toHaveLength(0)
	})

	it('presses the grip of a node that the keyboard lifts, until the drop', () => {
		renderUI(<QueryBuilder fields={fields} value={tree(['r1', 'r2'])} reorder />)

		const grip = screen.getByRole('button', { name: 'Move Title contains r1' })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { key: ' ' })

		expect(grip).toBePressed()

		fireEvent.keyDown(grip, { key: ' ' })

		expect(grip).not.toHaveAttribute('aria-pressed')
	})

	// A nested group's sole node can leave the group, so it shows a grip. The
	// root's sole node has no other group to go to, and under `requireRule` a
	// group keeps its last node.
	it('shows a grip on the sole node of a nested group, unless requireRule keeps it', () => {
		const value: QueryGroup = {
			...createGroup('and', [{ ...createGroup('and', [rule('x')]), id: 'g' }]),
			id: 'root',
		}

		const { container, rerender } = renderUI(<QueryBuilder fields={fields} value={value} reorder />)

		const handles = () =>
			allBySlot(container, 'query-reorder-handle').map((handle) =>
				handle.getAttribute('aria-label'),
			)

		expect(handles()).toEqual(['Move Title contains x'])

		rerender(<QueryBuilder fields={fields} value={value} reorder requireRule />)

		expect(handles()).toEqual([])
	})
})

describe('QueryBuilder move menu', () => {
	// r1, then the group g (x, y), then r2.
	const nested = (): QueryGroup => ({
		...createGroup('and', [
			rule('r1'),
			{ ...createGroup('or', [rule('x'), rule('y')]), id: 'g' },
			rule('r2'),
		]),
		id: 'root',
	})

	function Harness({
		value,
		onValueChange,
	}: {
		value: QueryGroup
		onValueChange?: (next: QueryGroup) => void
	}) {
		const [query, setQuery] = useState(value)

		return (
			<QueryBuilder
				fields={fields}
				value={query}
				onValueChange={(next) => {
					setQuery(next)

					onValueChange?.(next)
				}}
				reorder
			/>
		)
	}

	const ids = (group: QueryGroup) => group.children.map((child) => child.id)

	async function openMenu(name: string) {
		const user = setupUser()

		// A press through `userEvent` also arms the sensor of dnd-kit, which keeps a
		// listener for 50 ms.
		fireEvent.click(screen.getByRole('button', { name: `Move ${name}` }))

		return user
	}

	const labels = () => screen.getAllByRole('menuitem').map((item) => item.textContent)

	it('names the grip of each node after the node', () => {
		const { container } = renderUI(<Harness value={tree(['r1', 'r2'])} />)

		expect(
			allBySlot(container, 'query-reorder-handle').map((button) =>
				button.getAttribute('aria-label'),
			),
		).toEqual(['Move Title contains r1', 'Move Title contains r2'])
	})

	it('offers the moves in the group, and the move into the group below', async () => {
		renderUI(<Harness value={nested()} />)

		await openMenu('Title contains r1')

		expect(labels()).toEqual(['Move down', 'Move to bottom', 'Move into group below'])
	})

	it('offers the move into the group above', async () => {
		renderUI(<Harness value={nested()} />)

		await openMenu('Title contains r2')

		expect(labels()).toEqual(['Move up', 'Move to top', 'Move into group above'])
	})

	it('offers the move out of a nested group', async () => {
		renderUI(<Harness value={nested()} />)

		await openMenu('Title contains x')

		expect(labels()).toEqual(['Move down', 'Move to bottom', 'Move out of group'])
	})

	it('moves a node one place in its group, and announces it', async () => {
		const onValueChange = vi.fn()

		renderUI(<Harness value={tree(['r1', 'r2', 'r3'])} onValueChange={onValueChange} />)

		const user = await openMenu('Title contains r1')

		await user.click(screen.getByRole('menuitem', { name: 'Move down' }))

		expect(ids(onValueChange.mock.lastCall?.[0])).toEqual(['r2', 'r1', 'r3'])

		await expectAnnouncement('Title contains r1 moved to position 2 of 3', 'assertive')
	})

	it('moves a node into the group below, as its first node', async () => {
		const onValueChange = vi.fn()

		renderUI(<Harness value={nested()} onValueChange={onValueChange} />)

		const user = await openMenu('Title contains r1')

		await user.click(screen.getByRole('menuitem', { name: 'Move into group below' }))

		const next: QueryGroup = onValueChange.mock.lastCall?.[0]

		expect(ids(next)).toEqual(['g', 'r2'])

		expect(ids(next.children[0] as QueryGroup)).toEqual(['r1', 'x', 'y'])
	})

	it('moves a node out of its group, to the place after the group', async () => {
		const onValueChange = vi.fn()

		renderUI(<Harness value={nested()} onValueChange={onValueChange} />)

		const user = await openMenu('Title contains y')

		await user.click(screen.getByRole('menuitem', { name: 'Move out of group' }))

		const next: QueryGroup = onValueChange.mock.lastCall?.[0]

		expect(ids(next)).toEqual(['r1', 'g', 'y', 'r2'])
	})

	it('moves no node from a menu that stays open while a lock arrives', async () => {
		const onValueChange = vi.fn()

		const value = tree(['r1', 'r2'])

		const { rerender } = renderUI(
			<ControlScope locked={false}>
				<Harness value={value} onValueChange={onValueChange} />
			</ControlScope>,
		)

		const user = await openMenu('Title contains r1')

		rerender(
			<ControlScope locked>
				<Harness value={value} onValueChange={onValueChange} />
			</ControlScope>,
		)

		await user.click(screen.getByRole('menuitem', { name: 'Move down' }))

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('moves no node out of its group from a menu that stays open while a lock arrives', async () => {
		const onValueChange = vi.fn()

		const value = nested()

		const { rerender } = renderUI(
			<ControlScope locked={false}>
				<Harness value={value} onValueChange={onValueChange} />
			</ControlScope>,
		)

		const user = await openMenu('Title contains y')

		rerender(
			<ControlScope locked>
				<Harness value={value} onValueChange={onValueChange} />
			</ControlScope>,
		)

		await user.click(screen.getByRole('menuitem', { name: 'Move out of group' }))

		expect(onValueChange).not.toHaveBeenCalled()
	})
})

describe('QueryBuilder Escape of a keyboard lift', () => {
	/** The ids of the children of a group. */
	const ids = (group: QueryGroup) => group.children.map((child) => child.id)

	/** A builder whose owner can also change the tree, as a second editor does. */
	function renderShared(initial: QueryGroup) {
		const commits: QueryGroup[] = []

		let change: (edit: (tree: QueryGroup) => QueryGroup) => void = () => {}

		function Shared() {
			const [query, setQuery] = useState(initial)

			change = setQuery

			return (
				<QueryBuilder
					fields={fields}
					value={query}
					onValueChange={(next) => {
						commits.push(next)

						setQuery(next)
					}}
					reorder
				/>
			)
		}

		renderUI(<Shared />)

		return { commits, change: (edit: (tree: QueryGroup) => QueryGroup) => act(() => change(edit)) }
	}

	function press(id: string, key: string) {
		const grip = screen.getByRole('button', { name: `Move Title contains ${id}` })

		act(() => grip.focus())

		fireEvent.keyDown(grip, { key })
	}

	/** Adds a rule at the start of the tree. */
	const addFirst = (tree: QueryGroup): QueryGroup => ({
		...tree,
		children: [rule('new'), ...tree.children],
	})

	it('puts a node back beside its neighbors in its group', async () => {
		const { commits, change } = renderShared(tree(['r1', 'r2', 'r3']))

		press('r2', ' ')

		press('r2', 'ArrowDown')

		change(addFirst)

		press('r2', 'Escape')

		expect(ids(commits.at(-1) as QueryGroup)).toEqual(['new', 'r1', 'r2', 'r3'])

		await expectAnnouncement(
			'Returned Title contains r2 to position 3 of 4 in the query.',
			'assertive',
		)
	})

	it('moves nothing when an earlier lift made a step and this one made none', () => {
		const { commits, change } = renderShared(tree(['r1', 'r2', 'r3']))

		for (const key of [' ', 'ArrowDown', ' ', ' ']) press('r1', key)

		change((root) => ({ ...root, children: root.children.toSpliced(1, 0, rule('new')) }))

		press('r1', 'Escape')

		// The one commit is the step of the first lift.
		expect(commits.map(ids)).toEqual([['r2', 'r1', 'r3']])
	})

	it('puts a node back at the place of the newest lift', () => {
		const { commits } = renderShared(tree(['r1', 'r2', 'r3']))

		for (const key of [' ', 'ArrowDown', ' ']) press('r1', key)

		for (const key of [' ', 'ArrowDown', 'Escape']) press('r1', key)

		expect(ids(commits.at(-1) as QueryGroup)).toEqual(['r2', 'r1', 'r3'])
	})

	it('puts a node back beside its neighbors from another group', () => {
		const { commits, change } = renderShared({
			...createGroup('and', [
				rule('r1'),
				rule('r2'),
				{ ...createGroup('or', [rule('x')]), id: 'g' },
			]),
			id: 'root',
		})

		press('r2', ' ')

		press('r2', 'ArrowRight')

		change(addFirst)

		press('r2', 'Escape')

		expect(ids(commits.at(-1) as QueryGroup)).toEqual(['new', 'r1', 'r2', 'g'])
	})

	it.each([
		['at the start', 0],
		['directly before the node', 1],
		['directly after the node', 2],
	])('moves nothing when the lift made no step and the owner adds a rule %s', (_name, at) => {
		const { commits, change } = renderShared(tree(['r1', 'r2', 'r3']))

		press('r2', ' ')

		change((root) => ({ ...root, children: root.children.toSpliced(at, 0, rule('new')) }))

		press('r2', 'Escape')

		expect(commits).toEqual([])
	})
})
