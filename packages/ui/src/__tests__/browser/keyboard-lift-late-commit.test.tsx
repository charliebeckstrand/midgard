import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { List, ListItem } from '../../components/list'
import type { DashboardLayoutItem } from '../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../modules/dashboard'
import { readingOrder } from '../../modules/dashboard/engine/dashboard-layout'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanColumn,
	KanbanColumnBody,
} from '../../modules/kanban'
import { allBySlot, getSlot, renderUI, screen } from '../helpers'

/**
 * A keyboard lift keeps the focus and the lift when the consumer commits the
 * move late, for example after an `await`. The item gets the focus in the
 * commit that moves it, not on a guessed frame. A Kanban move across columns
 * mounts the card again, so only that commit can focus the new handle.
 *
 * Rides the real browser for real focus and a real blur.
 */
describe('keyboard lift with a late commit (real browser)', () => {
	type Item = { id: string; label: string }

	const items: Item[] = [
		{ id: 'a', label: 'Alpha' },
		{ id: 'b', label: 'Bravo' },
		{ id: 'c', label: 'Charlie' },
	]

	/** Commits `next` after a delay of more than one frame. */
	const later =
		<T,>(set: (next: T) => void) =>
		(next: T) => {
			setTimeout(() => set(next), 50)
		}

	it('keeps the lift of a List row', async () => {
		function Rows() {
			const [rows, setRows] = useState(items)

			return (
				<List items={rows} getKey={(item) => item.id} onReorder={later(setRows)}>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			)
		}

		renderUI(<Rows />)

		const rows = () => allBySlot(document.body, 'list-item')

		const order = () => rows().map((row) => row.dataset.itemId)

		const row = (id: string) => rows().find((node) => node.dataset.itemId === id) as HTMLElement

		row('a').focus()

		await userEvent.keyboard(' ')

		await userEvent.keyboard('{ArrowDown}')

		await expect.poll(order).toEqual(['b', 'a', 'c'])

		expect(row('a')).toHaveFocus()

		expect(row('a')).toHaveAttribute('data-lifted')

		await userEvent.keyboard('{ArrowDown}')

		await expect.poll(order).toEqual(['b', 'c', 'a'])

		expect(row('a')).toHaveFocus()
	})

	it('ends the lift on a press outside before the late commit', async () => {
		function Rows() {
			const [rows, setRows] = useState(items)

			const [held, setHeld] = useState<Item[] | null>(null)

			// The press that commits the held move is also the press outside the list.
			return (
				<>
					<List items={rows} getKey={(item) => item.id} onReorder={setHeld}>
						{(item) => <ListItem>{item.label}</ListItem>}
					</List>

					<button type="button" onClick={() => held && setRows(held)}>
						Commit
					</button>
				</>
			)
		}

		renderUI(<Rows />)

		const rows = () => allBySlot(document.body, 'list-item')

		const order = () => rows().map((row) => row.dataset.itemId)

		const row = (id: string) => rows().find((node) => node.dataset.itemId === id) as HTMLElement

		const commit = screen.getByRole('button', { name: 'Commit' })

		row('a').focus()

		await userEvent.keyboard(' ')

		await userEvent.keyboard('{ArrowDown}')

		expect(order()).toEqual(['a', 'b', 'c'])

		await userEvent.click(commit)

		expect(order()).toEqual(['b', 'a', 'c'])

		expect(commit).toHaveFocus()

		expect(row('a')).not.toHaveAttribute('data-lifted')
	})

	it('keeps the lift of a Kanban card', async () => {
		type Column = { id: string; items: Item[] }

		function Board() {
			const [columns, setColumns] = useState<Column[]>([
				{ id: 'todo', items },
				{ id: 'done', items: [] },
			])

			return (
				<Kanban
					columns={columns}
					getKey={(item: Item) => item.id}
					onReorder={later(setColumns)}
					aria-label="Board"
				>
					{columns.map((column) => (
						<KanbanColumn key={column.id} value={column.id} aria-label={column.id}>
							<KanbanColumnBody>
								{column.items.map((item) => (
									<KanbanCard key={item.id} value={item.id}>
										<KanbanCardHandle />
										<span>{item.label}</span>
									</KanbanCard>
								))}
							</KanbanColumnBody>
						</KanbanColumn>
					))}
				</Kanban>
			)
		}

		renderUI(<Board />)

		const cards = () => allBySlot(document.body, 'kanban-card')

		const order = () => cards().map((card) => card.dataset.cardId)

		const handle = (id: string) =>
			getSlot(
				cards().find((card) => card.dataset.cardId === id) as HTMLElement,
				'kanban-card-handle',
			)

		const column = () =>
			cards()
				.find((card) => card.dataset.cardId === 'a')
				?.closest<HTMLElement>('[aria-label="todo"], [aria-label="done"]')
				?.getAttribute('aria-label')

		handle('a').focus()

		await userEvent.keyboard(' ')

		await userEvent.keyboard('{ArrowDown}')

		await expect.poll(order).toEqual(['b', 'a', 'c'])

		expect(handle('a')).toHaveFocus()

		await userEvent.keyboard('{ArrowDown}')

		await expect.poll(order).toEqual(['b', 'c', 'a'])

		expect(handle('a')).toHaveFocus()

		// A move across columns mounts the card again.
		await userEvent.keyboard('{ArrowRight}')

		await expect.poll(column).toBe('done')

		expect(handle('a')).toHaveFocus()

		await userEvent.keyboard('{ArrowLeft}')

		await expect.poll(column).toBe('todo')

		expect(handle('a')).toHaveFocus()
	})

	it('keeps the lift of a Kanban card when the board renders before the late commit', async () => {
		type Task = Item & { status: string }

		const statuses = ['todo', 'done']

		function Board() {
			const [tasks, setTasks] = useState<Task[]>(items.map((item) => ({ ...item, status: 'todo' })))

			const [saving, setSaving] = useState(false)

			// The columns come from the tasks in each render, so each render gives a new array.
			const columns = statuses.map((status) => ({
				id: status,
				items: tasks.filter((task) => task.status === status),
			}))

			return (
				<Kanban
					columns={columns}
					getKey={(task: Task) => task.id}
					onReorder={(next) => {
						setSaving(true)

						setTimeout(() => {
							setTasks(
								next.flatMap((column) =>
									column.items.map((task) => ({ ...task, status: column.id })),
								),
							)

							setSaving(false)
						}, 50)
					}}
					aria-label="Board"
					aria-busy={saving}
				>
					{columns.map((column) => (
						<KanbanColumn key={column.id} value={column.id} aria-label={column.id}>
							<KanbanColumnBody>
								{column.items.map((task) => (
									<KanbanCard key={task.id} value={task.id}>
										<KanbanCardHandle />
										<span>{task.label}</span>
									</KanbanCard>
								))}
							</KanbanColumnBody>
						</KanbanColumn>
					))}
				</Kanban>
			)
		}

		renderUI(<Board />)

		const card = () =>
			allBySlot(document.body, 'kanban-card').find(
				(node) => node.dataset.cardId === 'a',
			) as HTMLElement

		const handle = () => getSlot(card(), 'kanban-card-handle')

		const column = () => card().closest<HTMLElement>('[data-column-id]')?.dataset.columnId

		handle().focus()

		await userEvent.keyboard(' ')

		await userEvent.keyboard('{ArrowRight}')

		await expect.poll(column).toBe('done')

		expect(handle()).toHaveFocus()

		await userEvent.keyboard('{ArrowLeft}')

		await expect.poll(column).toBe('todo')

		expect(handle()).toHaveFocus()
	})

	it('keeps the lift of a Dashboard tile', async () => {
		// At 320 px each tile starves, so the board stacks them in reading order.
		const start: DashboardLayoutItem[] = [
			{ id: 'a', x: 0, y: 0, w: 8, h: 8 },
			{ id: 'b', x: 8, y: 0, w: 8, h: 12 },
			{ id: 'c', x: 16, y: 0, w: 8, h: 4 },
		]

		let saved = start

		function Board() {
			const [layout, setLayout] = useState(start)

			return (
				<Dashboard
					aria-label="Board"
					editing
					layout={{
						value: layout,
						onValueChange: later((next: DashboardLayoutItem[]) => {
							saved = next

							setLayout(next)
						}),
					}}
				>
					<DashboardTile id="a" title="A" minWidth={280} />

					<DashboardTile id="b" title="B" minWidth={280} />

					<DashboardTile id="c" title="C" minWidth={280} />
				</Dashboard>
			)
		}

		renderUI(
			<div style={{ width: 320 }}>
				<Board />
			</div>,
		)

		const grip = () => screen.getByRole('button', { name: 'Move A' })

		const order = () => readingOrder(saved)

		grip().focus()

		await userEvent.keyboard(' ')

		await userEvent.keyboard('{ArrowDown}')

		await expect.poll(order).toEqual(['b', 'a', 'c'])

		await expect.poll(() => document.activeElement).toBe(grip())

		await userEvent.keyboard('{ArrowDown}')

		await expect.poll(order).toEqual(['b', 'c', 'a'])

		await expect.poll(() => document.activeElement).toBe(grip())
	})
})
