import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHeader,
	KanbanColumnTitle,
} from '../../../modules/kanban'
import { getSlot, renderUI, screen } from '../../helpers'
import { tooltipAfterHover } from '../helpers/tooltip'

/**
 * The title tooltip of a Kanban column, against the real floating engine and
 * the real layout. The jsdom suite sees no overflow and mocks
 * `@floating-ui/react`, so the reveal shows only here. A column has a fixed
 * width, so a long title clips to one line.
 */
describe('kanban column title truncation tooltip (real browser)', () => {
	type Item = { id: string; label: string }

	type Column = { id: string; title: string; items: Item[] }

	const LONG = 'Waiting on the design review from the platform team this sprint'

	const SHORT = 'Done'

	const COLUMNS: Column[] = [
		{ id: 'long', title: LONG, items: [{ id: 'a', label: 'Alpha' }] },
		{ id: 'short', title: SHORT, items: [{ id: 'b', label: 'Bravo' }] },
	]

	function Board() {
		const [columns, setColumns] = useState(COLUMNS)

		return (
			<div style={{ width: 960 }}>
				<button type="button">before</button>

				<Kanban
					columns={columns}
					getKey={(item: Item) => item.id}
					onReorder={setColumns}
					aria-label="Board"
				>
					{columns.map((column) => (
						<KanbanColumn key={column.id} value={column.id}>
							<KanbanColumnHeader>
								<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
							</KanbanColumnHeader>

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
			</div>
		)
	}

	/** The column named `title`, and its title element. */
	function parts(title: string) {
		const column = screen.getByRole('group', { name: title })

		return { column, heading: getSlot(column, 'kanban-column-title') }
	}

	it('clips a long title to one line with an ellipsis', () => {
		renderUI(<Board />)

		const { heading } = parts(LONG)

		expect(heading.scrollWidth).toBeGreaterThan(heading.clientWidth)

		// The tooltip trigger stamps `inline-flex`, and an ellipsis paints only on a block box.
		expect(getComputedStyle(heading)).toMatchObject({ display: 'block', textOverflow: 'ellipsis' })
	})

	it('shows the full title in a tooltip on a hover of a clipped title', async () => {
		renderUI(<Board />)

		await userEvent.hover(parts(LONG).heading)

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(LONG)
	})

	it('opens no tooltip on a title that fits the column', async () => {
		renderUI(<Board />)

		await userEvent.hover(parts(SHORT).heading)

		// An enabled tooltip opens at the 250 ms hover delay. Wait past it, with no
		// pointer leave to cancel it, and then look.
		expect(await tooltipAfterHover()).toBeNull()
	})

	/** Tabs from the button before the board to the handle of the first card. */
	const tabIntoColumn = vi.defineHelper(async () => {
		const before = screen.getByRole('button', { name: 'before' })

		// The pointer rests on the button before the board, so a hover cannot open the tooltip.
		await userEvent.hover(before)

		// A real Tab, not `focus()`. The tooltip opens on a focus that matches
		// `:focus-visible`, and an earlier test can leave a pointer input.
		before.focus()

		await userEvent.tab()

		expect(parts(LONG).column).toContainElement(document.activeElement as HTMLElement)
	})

	// The title is not focusable. The keyboard reaches the column through its
	// cards, so a focus in the column shows the reveal.
	it('shows the full title when the keyboard focus enters the column', async () => {
		renderUI(<Board />)

		await tabIntoColumn()

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(LONG)
	})

	// A click focuses the handle, but that focus does not match `:focus-visible`.
	it('opens no reveal when a click focuses a card of the column', async () => {
		renderUI(<Board />)

		const handle = getSlot(parts(LONG).column, 'kanban-card-handle')

		await userEvent.click(handle)

		expect(document.activeElement).toBe(handle)

		expect(await tooltipAfterHover()).toBeNull()
	})

	it('closes the focus reveal when the focus leaves the column', async () => {
		renderUI(<Board />)

		await tabIntoColumn()

		await screen.findByRole('tooltip')

		await userEvent.tab()

		expect(parts(SHORT).column).toContainElement(document.activeElement as HTMLElement)

		await expect.poll(() => screen.queryByRole('tooltip')).toBeNull()
	})

	it('closes the focus reveal on Escape while the focus stays in the column', async () => {
		renderUI(<Board />)

		await tabIntoColumn()

		await screen.findByRole('tooltip')

		const focused = document.activeElement

		await userEvent.keyboard('{Escape}')

		await expect.poll(() => screen.queryByRole('tooltip')).toBeNull()

		expect(document.activeElement).toBe(focused)
	})

	// The card takes the Escape of a lift first, so the press cancels the lift
	// and does not also put the reveal away.
	it('cancels a keyboard lift on Escape before it closes the reveal', async () => {
		renderUI(<Board />)

		await tabIntoColumn()

		await screen.findByRole('tooltip')

		const card = getSlot(parts(LONG).column, 'kanban-card')

		await userEvent.keyboard(' ')

		await expect.poll(() => card.hasAttribute('data-lifted')).toBe(true)

		await userEvent.keyboard('{Escape}')

		await expect.poll(() => card.hasAttribute('data-lifted')).toBe(false)

		expect(screen.getByRole('tooltip')).toHaveTextContent(LONG)

		await userEvent.keyboard('{Escape}')

		await expect.poll(() => screen.queryByRole('tooltip')).toBeNull()
	})

	// The move renders the card in the other column, and the focus follows it to
	// a new handle there. A browser that sends no blur for the removed handle
	// gives the first column no focus leave.
	it('moves the focus reveal with a lifted card into the next column', async () => {
		renderUI(<Board />)

		await tabIntoColumn()

		await screen.findByRole('tooltip')

		await userEvent.keyboard(' ')

		await userEvent.keyboard('{ArrowRight}')

		await expect.poll(() => parts(SHORT).column.contains(document.activeElement)).toBe(true)

		await expect.poll(() => screen.queryByRole('tooltip')).toBeNull()
	})
})
