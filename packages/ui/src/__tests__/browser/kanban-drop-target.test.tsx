import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanColumn,
	KanbanColumnBody,
} from '../../modules/kanban'
import { ControlScope } from '../../primitives/control/context'
import { renderUI } from '../helpers'
import { getCenter } from '../helpers/geometry/box'
import { drag } from './helpers/drag'

/**
 * Kanban drop target (real paint). A column takes `data-over` while a dragged
 * card from another column is in it, after the live move on drag-over. In light,
 * its fill then steps up one rung; in dark, only its outline does. The column that the drag started in stays quiet. jsdom compiles no Tailwind and
 * lays nothing out for the pointer sensor, so only a real browser reads the fill.
 */
describe('Kanban drop target (real browser)', () => {
	type Item = { id: string; label: string }

	type Column = { id: string; items: Item[] }

	type BoardProps = {
		initial: Column[]
		disabled?: boolean
		/** A lock scope around the board, as a `Form` gives while a submit runs. */
		locked?: boolean
		/** Sees each reorder before the board takes it. */
		onReorder?: (next: Column[]) => void
	}

	/** A board that takes each reorder, as an app does, so a live move lands. */
	function Board({ initial, disabled, locked = false, onReorder }: BoardProps) {
		const [columns, setColumns] = useState(initial)

		const reorder = (next: Column[]) => {
			onReorder?.(next)

			setColumns(next)
		}

		return (
			<ControlScope locked={locked}>
				<Kanban
					columns={columns}
					getKey={(item: Item) => item.id}
					onReorder={reorder}
					disabled={disabled}
					aria-label="Board"
				>
					{columns.map((column) => (
						<KanbanColumn key={column.id} value={column.id} aria-label={column.id}>
							<KanbanColumnBody>
								{column.items.map((item) => (
									<KanbanCard key={item.id} value={item.id}>
										<KanbanCardHandle />
										{item.label}
									</KanbanCard>
								))}
							</KanbanColumnBody>
						</KanbanColumn>
					))}
				</Kanban>
			</ControlScope>
		)
	}

	function board(initial: Column[], onReorder?: (next: Column[]) => void) {
		const { container, rerender } = renderUI(<Board initial={initial} onReorder={onReorder} />)

		// The same component type keeps the board state through the rerender.
		const disable = () => rerender(<Board initial={initial} onReorder={onReorder} disabled />)

		const lock = () => rerender(<Board initial={initial} onReorder={onReorder} locked />)

		const column = (id: string) => {
			const el = container.querySelector<HTMLElement>(`[data-column-id="${id}"]`)

			if (!el) throw new Error(`expected the column ${id}`)

			return el
		}

		const card = (id: string) => {
			const el = container.querySelector<HTMLElement>(`[data-card-id="${id}"]`)

			if (!el) throw new Error(`expected the card ${id}`)

			return el
		}

		// The handle is the only drag surface of a card.
		const handle = (id: string) => {
			const el = card(id).querySelector<HTMLElement>('[data-slot="kanban-card-handle"]')

			if (!el) throw new Error(`expected the handle of the card ${id}`)

			return el
		}

		return { column, card, handle, disable, lock }
	}

	it('steps up the light fill of an empty column while a card is over it', async () => {
		const { column, handle } = board([
			{ id: 'todo', items: [{ id: 'a', label: 'Alpha' }] },
			{ id: 'done', items: [] },
		])

		const target = column('done')

		const resting = getComputedStyle(target).backgroundColor

		const from = getCenter(handle('a'))

		const held = await drag(handle('a'), from, [{ x: from.x, y: from.y + 20 }, getCenter(target)])

		await expect.poll(() => target.hasAttribute('data-over')).toBe(true)

		expect(getComputedStyle(target).backgroundColor).not.toBe(resting)

		expect(column('todo')).not.toHaveAttribute('data-over')

		await held.release()

		await expect.poll(() => target.hasAttribute('data-over')).toBe(false)

		expect(getComputedStyle(target).backgroundColor).toBe(resting)
	})

	it('steps up the light fill of a column that holds cards once the card moves into it', async () => {
		const { column, card, handle } = board([
			{ id: 'todo', items: [{ id: 'a', label: 'Alpha' }] },
			{ id: 'done', items: [{ id: 'b', label: 'Bravo' }] },
		])

		const target = column('done')

		const resting = getComputedStyle(target).backgroundColor

		const from = getCenter(handle('a'))

		const held = await drag(handle('a'), from, [
			{ x: from.x, y: from.y + 20 },
			getCenter(card('b')),
		])

		await expect.poll(() => target.hasAttribute('data-over')).toBe(true)

		expect(getComputedStyle(target).backgroundColor).not.toBe(resting)

		expect(column('todo')).not.toHaveAttribute('data-over')

		await held.release()

		await expect.poll(() => target.hasAttribute('data-over')).toBe(false)
	})

	it('keeps the column that the drag started in quiet', async () => {
		const { column, card, handle } = board([
			{
				id: 'todo',
				items: [
					{ id: 'a', label: 'Alpha' },
					{ id: 'c', label: 'Charlie' },
				],
			},
			{ id: 'done', items: [{ id: 'b', label: 'Bravo' }] },
		])

		const source = column('todo')

		const from = getCenter(handle('a'))

		// The lift, and a reorder in place over the card below it.
		const held = await drag(handle('a'), from, [
			{ x: from.x, y: from.y + 20 },
			getCenter(card('c')),
		])

		await expect.poll(() => card('a').hasAttribute('data-dragging')).toBe(true)

		expect(source).not.toHaveAttribute('data-over')

		await held.release()

		expect(source).not.toHaveAttribute('data-over')
	})

	it.each([
		{ change: 'turns disabled', apply: 'disable' },
		{ change: 'turns locked', apply: 'lock' },
	] as const)(
		'cancels the drop and reverts the move when the board $change during the drag',
		async ({ apply }) => {
			const initial: Column[] = [
				{ id: 'todo', items: [{ id: 'a', label: 'Alpha' }] },
				{ id: 'done', items: [{ id: 'b', label: 'Bravo' }] },
			]

			const onReorder = vi.fn<(next: Column[]) => void>()

			const view = board(initial, onReorder)

			const { column, card, handle } = view

			const target = column('done')

			const from = getCenter(handle('a'))

			const held = await drag(handle('a'), from, [
				{ x: from.x, y: from.y + 20 },
				getCenter(card('b')),
			])

			// The live move puts the card in the other column.
			await expect.poll(() => target.hasAttribute('data-over')).toBe(true)

			expect(target).toContainElement(card('a'))

			const calls = onReorder.mock.calls.length

			view[apply]()

			await held.release()

			// The drop reports only the revert.
			await expect.poll(() => onReorder.mock.calls.length).toBe(calls + 1)

			// The drop is a cancel, so the board reports the columns from the drag start.
			await expect.poll(() => onReorder.mock.lastCall?.[0]).toEqual(initial)

			expect(column('todo')).toContainElement(card('a'))

			expect(target).not.toHaveAttribute('data-over')

			expect(column('todo')).not.toHaveAttribute('data-over')

			expect(document.head.querySelector('style[data-drag-cursor]')).toBeNull()
		},
	)
})
