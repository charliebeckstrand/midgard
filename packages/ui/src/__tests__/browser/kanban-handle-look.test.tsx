import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHandle,
	KanbanColumnHeader,
} from '../../modules/kanban'
import { getSlot, renderUI } from '../helpers'

/**
 * The column handle and the card handle are small buttons in a flex row, and each
 * one is a keyboard stop. jsdom computes no size and no style of a recipe.
 */
describe('kanban handles (real browser)', () => {
	const columns = ['todo', 'done'].map((id) => ({ id, items: [{ id: `${id}-card` }] }))

	const wide = <span className="w-96 shrink-0">A title that does not shrink</span>

	it.each(['kanban-column-handle', 'kanban-card-handle'])(
		'keeps the size of %s beside wide content, and rings it on keyboard focus',
		async (slot) => {
			const { container } = renderUI(
				<Kanban
					columns={columns}
					getKey={(item: { id: string }) => item.id}
					onReorder={vi.fn()}
					onColumnReorder={vi.fn()}
					aria-label="Board"
				>
					{columns.map((column) => (
						<KanbanColumn key={column.id} value={column.id} aria-label={column.id}>
							<KanbanColumnHeader>
								<KanbanColumnHandle />
								{wide}
							</KanbanColumnHeader>
							<KanbanColumnBody>
								{column.items.map((item) => (
									<KanbanCard key={item.id} value={item.id}>
										<KanbanCardHandle />
										{wide}
									</KanbanCard>
								))}
							</KanbanColumnBody>
						</KanbanColumn>
					))}
				</Kanban>,
			)

			const handle = getSlot(container, slot)

			expect(handle.offsetWidth).toBe(24)

			for (let stop = 0; stop < 5 && document.activeElement !== handle; stop++) {
				await userEvent.tab()
			}

			expect(handle).toHaveFocus()

			const { outlineStyle, outlineWidth } = getComputedStyle(handle)

			// The default ring of the browser is `auto` and 1px wide.
			expect([outlineStyle, outlineWidth]).toEqual(['solid', '2px'])
		},
	)
})
