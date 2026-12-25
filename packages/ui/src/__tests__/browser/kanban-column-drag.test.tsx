import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { KanbanColumnReorderDetail, KanbanMove } from '../../modules/kanban'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHandle,
	KanbanColumnHeader,
	KanbanColumnTitle,
} from '../../modules/kanban'
import { getSlot, present, renderUI } from '../helpers'
import { getCenter } from '../helpers/geometry/box'
import { drag } from './helpers/drag'

/**
 * Pointer drags of a board with a column rule and a column order (real layout).
 * One `<DndContext>` holds the drag of the cards and the drag of the columns, so
 * the cases read that each drag moves only its own kind. jsdom lays nothing out
 * for the collision detection, so only a real browser finds the column.
 */

type Item = { id: string }

type Column = { id: string; items: Item[] }

const start: Column[] = [
	{ id: 'todo', items: [{ id: 'a' }] },
	{ id: 'full', items: [{ id: 'b' }] },
	{ id: 'done', items: [{ id: 'c' }] },
]

function Board({
	canMove,
	onReorder,
	onColumnReorder,
	fits = false,
	initial = start,
}: {
	initial?: Column[]
	/** Whether the columns are narrow, so the board does not scroll during a drag. */
	fits?: boolean
	canMove?: (item: Item, move: KanbanMove<Column>) => boolean
	onReorder?: (next: Column[]) => void
	onColumnReorder?: (next: Column[], detail: KanbanColumnReorderDetail) => void
}) {
	const [columns, setColumns] = useState(initial)

	return (
		<Kanban
			columns={columns}
			getKey={(item: Item) => item.id}
			canMove={canMove}
			onReorder={(next) => {
				setColumns(next)

				onReorder?.(next)
			}}
			onColumnReorder={(next, detail) => {
				setColumns(next)

				onColumnReorder?.(next, detail)
			}}
			aria-label="Board"
		>
			{columns.map((column) => (
				<KanbanColumn key={column.id} value={column.id} className={fits ? 'w-28' : undefined}>
					<KanbanColumnHeader>
						<KanbanColumnHandle />
						<KanbanColumnTitle>{column.id}</KanbanColumnTitle>
					</KanbanColumnHeader>
					<KanbanColumnBody>
						{column.items.map((item) => (
							<KanbanCard key={item.id} value={item.id}>
								<KanbanCardHandle />
								{item.id}
							</KanbanCard>
						))}
					</KanbanColumnBody>
				</KanbanColumn>
			))}
		</Kanban>
	)
}

function query(container: HTMLElement) {
	const get = (selector: string) =>
		present(container.querySelector<HTMLElement>(selector), selector)

	return {
		column: (id: string) => get(`[data-slot="kanban-column"][data-column-id="${id}"]`),
		card: (id: string) => get(`[data-slot="kanban-card"][data-card-id="${id}"]`),
		grip: (id: string) => get(`[data-slot="kanban-card-handle"][data-card-id="${id}"]`),
		columnGrip: (id: string) => get(`[data-slot="kanban-column-handle"][data-column-id="${id}"]`),
	}
}

describe('Kanban column rule under a pointer drag (real browser)', () => {
	const notFull = (_item: Item, { to }: KanbanMove<Column>) => to.id !== 'full'

	it('turns the column that refuses the card red, and a drop there changes nothing', async () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<Board fits canMove={notFull} onReorder={onReorder} />)

		const { column, card, grip } = query(container)

		const cursor = () => document.head.querySelector('style[data-drag-cursor]')?.textContent

		const resting = getComputedStyle(column('full')).outlineColor

		const from = getCenter(grip('a'))

		const held = await drag(grip('a'), from, [{ x: from.x, y: from.y + 20 }, getCenter(grip('b'))])

		await expect.poll(() => column('full').hasAttribute('data-refused')).toBe(true)

		expect(getComputedStyle(column('full')).outlineColor).not.toBe(resting)

		expect(cursor()).toContain('not-allowed')

		expect(column('full')).not.toHaveAttribute('data-over')

		expect(column('done')).not.toHaveAttribute('data-refused')

		await held.release()

		expect(column('todo')).toContainElement(card('a'))

		expect(onReorder).not.toHaveBeenCalled()

		expect(column('full')).not.toHaveAttribute('data-refused')
	})

	it('ends the red and the not-allowed cursor when the card leaves the column', async () => {
		const { container } = renderUI(<Board fits canMove={notFull} />)

		const { column, grip } = query(container)

		const from = getCenter(grip('a'))

		const over = getCenter(grip('b'))

		const held = await drag(grip('a'), from, [
			{ x: from.x, y: from.y + 20 },
			over,
			getCenter(grip('c')),
		])

		await expect.poll(() => column('done').hasAttribute('data-over')).toBe(true)

		expect(column('full')).not.toHaveAttribute('data-refused')

		expect(document.head.querySelector('style[data-drag-cursor]')?.textContent).toContain(
			'grabbing',
		)

		await held.release()
	})

	it('puts a card that entered another column back at its start over a column that refuses it', async () => {
		const onReorder = vi.fn<(next: Column[]) => void>()

		const { container } = renderUI(<Board fits canMove={notFull} onReorder={onReorder} />)

		const { column, card, grip } = query(container)

		const from = getCenter(grip('a'))

		const over = getCenter(grip('c'))

		const back = getCenter(grip('b'))

		const held = await drag(grip('a'), from, [
			{ x: from.x, y: from.y + 20 },
			over,
			{ x: over.x, y: over.y + 4 },
			back,
			{ x: back.x, y: back.y + 4 },
		])

		// The live region of the drag says that the card is back, not in the full column.
		await expect
			.poll(() => document.querySelector('[id^="DndLiveRegion"]')?.textContent)
			.toBe('Returned a to position 1 of 1 in todo.')

		await held.release()

		expect(onReorder.mock.calls[0]?.[0][2]?.items.map((item) => item.id)).toContain('a')

		expect(onReorder.mock.lastCall?.[0]).toEqual(start)

		expect(column('todo')).toContainElement(card('a'))
	})
})

describe('Kanban column reorder under a pointer drag (real browser)', () => {
	it('moves the column on the row, and reports it once, on the drop', async () => {
		const onReorder = vi.fn()

		const onColumnReorder = vi.fn<(next: Column[], detail: KanbanColumnReorderDetail) => void>()

		const { container } = renderUI(
			<Board onReorder={onReorder} onColumnReorder={onColumnReorder} />,
		)

		const { column, columnGrip } = query(container)

		const from = getCenter(columnGrip('todo'))

		const { top } = column('todo').getBoundingClientRect()

		const held = await drag(columnGrip('todo'), from, [
			{ x: from.x + 20, y: from.y },
			{ x: getCenter(columnGrip('full')).x + 20, y: from.y + 60 },
		])

		await expect.poll(() => column('todo').hasAttribute('data-dragging')).toBe(true)

		// The column follows the pointer along the row only.
		expect(column('todo').getBoundingClientRect().top).toBeCloseTo(top, 0)

		expect(onColumnReorder).not.toHaveBeenCalled()

		await held.release()

		await expect.poll(() => onColumnReorder.mock.calls.length).toBe(1)

		expect(onColumnReorder.mock.lastCall?.[0].map((next) => next.id)).toEqual([
			'full',
			'todo',
			'done',
		])

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('leaves a column that the board shows in part in place when its drag starts', async () => {
		const onColumnReorder = vi.fn()

		const { container } = renderUI(<Board onColumnReorder={onColumnReorder} />)

		const { column, columnGrip } = query(container)

		const board = getSlot(container, 'kanban')

		const { left, right } = column('full').getBoundingClientRect()

		// The case needs a column that the edge of the board cuts.
		expect(right).toBeGreaterThan(board.getBoundingClientRect().right)

		const from = getCenter(columnGrip('full'))

		const held = await drag(columnGrip('full'), from, [{ x: from.x + 12, y: from.y }])

		await expect.poll(() => column('full').hasAttribute('data-dragging')).toBe(true)

		expect(column('full').getBoundingClientRect().left).toBeGreaterThanOrEqual(left)

		await held.release()

		expect(onColumnReorder).not.toHaveBeenCalled()
	})

	it('does not make the row wider when a column goes past its end', async () => {
		const { container } = renderUI(<Board />)

		const { columnGrip } = query(container)

		const board = getSlot(container, 'kanban')

		const width = board.scrollWidth

		const from = getCenter(columnGrip('todo'))

		const held = await drag(columnGrip('todo'), from, [
			{ x: from.x + 20, y: from.y },
			{ x: from.x + 2000, y: from.y },
		])

		await expect.poll(() => board.scrollLeft).toBe(width - board.clientWidth)

		expect(board.scrollWidth).toBe(width)

		await held.release()
	})

	it('hides the columns under a dragged column', async () => {
		const { container } = renderUI(<Board />)

		const { column, columnGrip } = query(container)

		// The tint of a column at rest is translucent.
		expect(getComputedStyle(column('todo')).backgroundColor).toMatch(/ \/ |rgba/)

		const from = getCenter(columnGrip('todo'))

		const held = await drag(columnGrip('todo'), from, [{ x: from.x + 40, y: from.y }])

		await expect.poll(() => column('todo').hasAttribute('data-dragging')).toBe(true)

		expect(getComputedStyle(column('todo')).backgroundColor).not.toMatch(/ \/ |rgba/)

		await held.release()
	})

	it('scrolls a column into view when the keyboard moves it', async () => {
		const { container } = renderUI(<Board />)

		const { column, columnGrip } = query(container)

		const board = getSlot(container, 'kanban')

		columnGrip('todo').focus()

		await userEvent.keyboard(' {End}')

		await expect
			.poll(() => column('todo').getBoundingClientRect().right)
			.toBeLessThanOrEqual(board.getBoundingClientRect().right + 1)

		expect(columnGrip('todo')).toHaveFocus()

		await userEvent.keyboard('{Escape}')

		await expect.poll(() => board.scrollLeft).toBe(0)
	})

	it('moves no column when a card crosses the board', async () => {
		const onColumnReorder = vi.fn()

		const { container } = renderUI(<Board fits onColumnReorder={onColumnReorder} />)

		const { column, card, grip } = query(container)

		const from = getCenter(grip('a'))

		const held = await drag(grip('a'), from, [{ x: from.x, y: from.y + 20 }, getCenter(grip('c'))])

		await held.release()

		await expect.poll(() => column('done').contains(card('a'))).toBe(true)

		expect(onColumnReorder).not.toHaveBeenCalled()
	})

	it('does not scroll the board when it mounts with the focus in a column', () => {
		const items: Column[] = start.map((column) => ({ ...column, items: [] }))

		const { container } = renderUI(
			<Kanban columns={items} getKey={(item: Item) => item.id} aria-label="Board">
				{items.map((column) => (
					<KanbanColumn key={column.id} value={column.id} aria-label={column.id}>
						<button type="button" ref={(node) => node?.focus({ preventScroll: true })}>
							{column.id}
						</button>
					</KanbanColumn>
				))}
			</Kanban>,
		)

		// The last column takes the focus, and it is past the edge of the board.
		expect(document.activeElement).toHaveTextContent('done')

		expect(getSlot(container, 'kanban').scrollLeft).toBe(0)
	})

	it('drags a card, not a column, when the two have the same key', async () => {
		const onColumnReorder = vi.fn()

		const same: Column[] = [
			{ id: '1', items: [{ id: '1' }] },
			{ id: '2', items: [{ id: '2' }] },
		]

		const { container } = renderUI(<Board fits initial={same} onColumnReorder={onColumnReorder} />)

		const { column, card, grip } = query(container)

		const from = getCenter(grip('1'))

		const held = await drag(grip('1'), from, [{ x: from.x, y: from.y + 20 }, getCenter(grip('2'))])

		await held.release()

		await expect.poll(() => column('2').contains(card('1'))).toBe(true)

		expect(onColumnReorder).not.toHaveBeenCalled()
	})

	it('names the moved column by its own key', async () => {
		const onColumnReorder = vi.fn<(next: Column[], detail: KanbanColumnReorderDetail) => void>()

		const { container } = renderUI(<Board fits onColumnReorder={onColumnReorder} />)

		const { columnGrip } = query(container)

		const from = getCenter(columnGrip('todo'))

		const held = await drag(columnGrip('todo'), from, [
			{ x: from.x + 20, y: from.y },
			getCenter(columnGrip('done')),
		])

		await held.release()

		await expect
			.poll(() => onColumnReorder.mock.lastCall?.[1])
			.toEqual({ key: 'todo', from: 0, to: 2 })
	})

	it('holds a column in the row of a right-to-left board', async () => {
		const { container } = renderUI(
			<div dir="rtl">
				<Board />
			</div>,
		)

		const { column, columnGrip } = query(container)

		const board = getSlot(container, 'kanban')

		const width = board.scrollWidth

		const { left } = column('todo').getBoundingClientRect()

		const from = getCenter(columnGrip('todo'))

		const held = await drag(columnGrip('todo'), from, [
			{ x: from.x - 20, y: from.y },
			{ x: from.x - 40, y: from.y },
		])

		// The first column is at the right end, and follows the pointer to the left.
		await expect.poll(() => column('todo').getBoundingClientRect().left).toBeCloseTo(left - 40, 0)

		await held.release()

		const past = await drag(columnGrip('todo'), from, [
			{ x: from.x - 20, y: from.y },
			{ x: from.x - 2000, y: from.y },
		])

		// The row ends to the left of the visible box of the board.
		const end = board.getBoundingClientRect().left - (width - board.clientWidth)

		await expect.poll(() => column('todo').getBoundingClientRect().left).toBeCloseTo(end, 0)

		expect(board.scrollWidth).toBe(width)

		await past.release()
	})
})
