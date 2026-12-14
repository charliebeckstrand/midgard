import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { KanbanReorderDetail } from '../../modules/kanban'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanColumn,
	KanbanColumnBody,
} from '../../modules/kanban'
import { renderUI } from '../helpers'
import { getCenter } from '../helpers/geometry/box'
import { drag } from './helpers/drag'

/**
 * The reports of a pointer drag on a Kanban board. Each `onReorder` gives its
 * move, and `onReorderStart` and `onReorderEnd` come around them. A real
 * browser runs the drag, because jsdom lays nothing out for the pointer sensor.
 */
describe('Kanban pointer reorder reports (real browser)', () => {
	type Item = { id: string; label: string }

	type Column = { id: string; items: Item[] }

	const initial: Column[] = [
		{ id: 'todo', items: [{ id: 'a', label: 'Alpha' }] },
		{ id: 'done', items: [{ id: 'b', label: 'Bravo' }] },
	]

	/** A board that takes each reorder, as an app does, and logs each report. */
	function Board({ log }: { log: string[] }) {
		const [columns, setColumns] = useState(initial)

		const reorder = (next: Column[], move: KanbanReorderDetail) => {
			log.push(`reorder ${move.key} ${move.fromColumn}${move.from}>${move.toColumn}${move.to}`)

			setColumns(next)
		}

		return (
			<Kanban
				columns={columns}
				getKey={(item: Item) => item.id}
				onReorder={reorder}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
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
		)
	}

	it('reports the move into another column, and ends the drag after it', async () => {
		const log: string[] = []

		const { container } = renderUI(<Board log={log} />)

		const find = (selector: string) => {
			const el = container.querySelector<HTMLElement>(selector)

			if (!el) throw new Error(`expected ${selector}`)

			return el
		}

		const handle = find('[data-card-id="a"] [data-slot="kanban-card-handle"]')

		const from = getCenter(handle)

		const held = await drag(handle, from, [
			{ x: from.x, y: from.y + 20 },
			getCenter(find('[data-card-id="b"]')),
		])

		await expect.poll(() => log).toEqual(['start a', 'reorder a todo0>done0'])

		await held.release()

		// The drop is at the slot where the card came into the column, so it
		// reports no second move.
		await expect.poll(() => log).toEqual(['start a', 'reorder a todo0>done0', 'end a'])
	})
})
