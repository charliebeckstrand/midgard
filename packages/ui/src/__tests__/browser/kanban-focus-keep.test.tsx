import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanColumn,
	KanbanColumnBody,
} from '../../modules/kanban'
import { getSlot, renderUI, waitFor } from '../helpers'

/**
 * The board keeps the focus when a focused handle leaves the DOM, and a lifted
 * card that the app removes ends its lift.
 *
 * Rides the real browser, because Chromium sends a `focusout` for a focused
 * element that leaves the DOM, and jsdom does not.
 */
describe('kanban focus keep (real browser)', () => {
	type Item = { id: string; label: string }

	type Column = { id: string; items: Item[] }

	const columns: Column[] = [
		{
			id: 'todo',
			items: [
				{ id: 'a', label: 'Alpha' },
				{ id: 'b', label: 'Bravo' },
			],
		},
	]

	const withoutAlpha: Column[] = [{ id: 'todo', items: [{ id: 'b', label: 'Bravo' }] }]

	function Board({ cols, disabled, log }: { cols: Column[]; disabled?: boolean; log: string[] }) {
		return (
			<Kanban
				columns={cols}
				getKey={(item: Item) => item.id}
				onReorder={() => {}}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
				disabled={disabled}
				aria-label="Board"
			>
				{cols.map((column) => (
					<KanbanColumn key={column.id} value={column.id} aria-label="Todo">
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

	it('ends the lift of a card that the app removes, and focuses the board', async () => {
		const log: string[] = []

		const { container, rerender } = renderUI(<Board cols={columns} log={log} />)

		await userEvent.tab()

		await userEvent.keyboard(' ')

		rerender(<Board cols={withoutAlpha} log={log} />)

		const board = getSlot(container, 'kanban')

		await waitFor(() => expect(document.activeElement).toBe(board))

		expect(log).toEqual(['start a', 'end a'])

		expect(board.getAttribute('tabindex')).toBe('-1')
	})

	it('focuses the board when it turns disabled under a focused handle', async () => {
		const { container, rerender } = renderUI(<Board cols={columns} log={[]} />)

		await userEvent.tab()

		rerender(<Board cols={columns} log={[]} disabled />)

		await waitFor(() => expect(document.activeElement).toBe(getSlot(container, 'kanban')))
	})
})
