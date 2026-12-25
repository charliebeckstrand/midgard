import type { ReactNode } from 'react'
import { Fragment, createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { KanbanMove, KanbanReorderDetail } from '../../modules/kanban'
import {
	Kanban,
	KanbanCard,
	KanbanCardHandle,
	KanbanCardSkeleton,
	KanbanColumn,
	KanbanColumnBody,
	KanbanColumnHandle,
	KanbanColumnHeader,
	KanbanColumnTitle,
} from '../../modules/kanban'
import { ControlScope } from '../../primitives/control/context'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import {
	act,
	allBySlot,
	ariaTarget,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	present,
	renderUI,
	screen,
	setupUser,
	waitFor,
	within,
} from '../helpers'
import { axe } from '../helpers/axe'

type Item = { id: string; title: string }

type Column = { id: string; title: string; items: Item[] }

const columns: Column[] = [
	{ id: 'todo', title: 'Todo', items: [{ id: '1', title: 'One' }] },
	{ id: 'done', title: 'Done', items: [{ id: '2', title: 'Two' }] },
]

function Board({ onReorder }: { onReorder?: (next: Column[]) => void } = {}) {
	return (
		<Kanban
			columns={columns}
			getKey={(item: Item) => item.id}
			onReorder={onReorder}
			aria-label="Board"
		>
			{columns.map((column) => (
				<KanbanColumn key={column.id} value={column.id} aria-label={column.title}>
					<KanbanColumnHeader>
						<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
					</KanbanColumnHeader>
					<KanbanColumnBody empty="Empty">
						{column.items.map((item) => (
							<KanbanCard key={item.id} value={item.id}>
								<KanbanCardHandle />
								{item.title}
							</KanbanCard>
						))}
					</KanbanColumnBody>
				</KanbanColumn>
			))}
		</Kanban>
	)
}

// Stateful board with several cards so keyboard reorder and cross-card focus
// movement re-render against live state.
const keyboardColumns: Column[] = [
	{
		id: 'todo',
		title: 'Todo',
		items: [
			{ id: 'a', title: 'A' },
			{ id: 'b', title: 'B' },
			{ id: 'c', title: 'C' },
		],
	},
	{ id: 'done', title: 'Done', items: [{ id: 'd', title: 'D' }] },
]

function KeyboardBoard({
	onReorder,
	onReorderStart,
	onReorderEnd,
	disabled,
}: {
	onReorder?: (next: Column[], detail: KanbanReorderDetail) => void
	onReorderStart?: (key: string) => void
	onReorderEnd?: (key: string) => void
	disabled?: boolean
} = {}) {
	const [cols, setCols] = useState(keyboardColumns)

	return (
		<Kanban
			columns={cols}
			getKey={(item: Item) => item.id}
			aria-label="Board"
			onReorder={(next, detail) => {
				setCols(next)

				onReorder?.(next, detail)
			}}
			onReorderStart={onReorderStart}
			onReorderEnd={onReorderEnd}
			disabled={disabled}
		>
			{cols.map((column) => (
				<KanbanColumn key={column.id} value={column.id} aria-label={column.title}>
					<KanbanColumnHeader>
						<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
					</KanbanColumnHeader>
					<KanbanColumnBody empty="Empty">
						{column.items.map((item) => (
							<KanbanCard key={item.id} value={item.id}>
								<KanbanCardHandle />
								{item.title}
							</KanbanCard>
						))}
					</KanbanColumnBody>
				</KanbanColumn>
			))}
		</Kanban>
	)
}

/** The card of `id` on the board. */
const getCard = (root: HTMLElement, id: string) =>
	present(root.querySelector(`[data-card-id="${id}"]`), `[data-card-id="${id}"]`)

/** The handle of the card of `id`: the keyboard stop of the card. */
const getHandle = (root: HTMLElement, id: string) =>
	present(
		root.querySelector<HTMLElement>(`[data-slot="kanban-card-handle"][data-card-id="${id}"]`),
		`handle ${id}`,
	)

/** Focuses the handle of the card of `id`, and lifts the card with Space. */
const liftedCard = (root: HTMLElement, id = 'a') => {
	const handle = getHandle(root, id)

	act(() => handle.focus())

	fireEvent.keyDown(handle, { key: ' ' })

	return handle
}

/**
 * A board with one column that holds the card `1`. The board is interactive
 * unless `interactive` is false. A case gives the flags and the content of the
 * card.
 */
function OneCard({
	interactive = true,
	disabled,
	label,
	card,
	children,
}: {
	interactive?: boolean
	disabled?: boolean
	/** The `aria-label` of the column. */
	label?: string
	/** The props of the card, other than its value. */
	card?: { id?: string; 'aria-label'?: string }
	children: ReactNode
}) {
	return (
		<Kanban
			columns={columns}
			getKey={(item: Item) => item.id}
			onReorder={interactive ? () => {} : undefined}
			disabled={disabled}
			aria-label="Board"
		>
			<KanbanColumn value="todo" aria-label={label}>
				<KanbanColumnBody>
					<KanbanCard value="1" {...card}>
						{children}
					</KanbanCard>
				</KanbanColumnBody>
			</KanbanColumn>
		</Kanban>
	)
}

describe('Kanban', () => {
	it('renders a labeled data-slot="kanban" root with one KanbanColumn per column', () => {
		const { container } = renderUI(<Board />)

		const el = bySlot(container, 'kanban')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('SECTION')

		expect(bySlot(container, 'kanban')).toHaveAttribute('aria-label', 'Board')

		expect(allBySlot(container, 'kanban-column')).toHaveLength(2)
	})

	it('gives the board node to a consumer ref', () => {
		const ref = createRef<HTMLElement>()

		const { container } = renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board" ref={ref} />,
		)

		expect(ref.current).toBe(bySlot(container, 'kanban'))
	})
})

describe('KanbanColumn', () => {
	it('renders with data-slot="kanban-column" and exposes the column id', () => {
		const { container } = renderUI(<Board />)

		const column = bySlot(container, 'kanban-column')

		expect(column).toBeInTheDocument()

		expect(column).toHaveAttribute('data-column-id', 'todo')
	})

	it('renders column header, title, and body slots with the title text', () => {
		const { container } = renderUI(<Board />)

		expect(bySlot(container, 'kanban-column-header')).toBeInTheDocument()

		expect(bySlot(container, 'kanban-column-title')).toBeInTheDocument()

		expect(bySlot(container, 'kanban-column-body')).toBeInTheDocument()

		expect(screen.getByText('Todo')).toBeInTheDocument()

		expect(screen.getByText('Done')).toBeInTheDocument()
	})
})

describe('KanbanCard', () => {
	it('renders one data-slot="kanban-card" per item across all columns, exposing the card id', () => {
		const { container } = renderUI(<Board />)

		const card = bySlot(container, 'kanban-card')

		expect(card).toBeInTheDocument()

		expect(card).toHaveAttribute('data-card-id', '1')

		expect(allBySlot(container, 'kanban-card')).toHaveLength(2)
	})

	it('marks cards read-only (not disabled) and omits the aria-label when onReorder is absent', () => {
		const { container } = renderUI(<OneCard interactive={false}>One</OneCard>)

		const card = bySlot(container, 'kanban-card')

		expect(card).toHaveAttribute('data-readonly')

		expect(card).not.toHaveAttribute('data-disabled')

		expect(card).not.toHaveAttribute('aria-label')
	})

	it('marks cards disabled (not read-only) when the board is disabled', () => {
		const { container } = renderUI(<OneCard disabled>One</OneCard>)

		const card = bySlot(container, 'kanban-card')

		expect(card).toHaveAttribute('data-disabled')

		expect(card).not.toHaveAttribute('data-readonly')
	})

	it('dims the column body as one box, not each card, when the board is disabled', () => {
		const { container, rerender } = renderUI(
			<OneCard disabled>
				<KanbanCardHandle />
				One
			</OneCard>,
		)

		const body = bySlot(container, 'kanban-column-body')

		expect(body).toHaveAttribute('data-disabled')

		expect(body).toHaveClass('data-disabled:opacity-50')

		expect(bySlot(container, 'kanban-card')).not.toHaveClass('data-disabled:opacity-50')

		rerender(
			<OneCard>
				<KanbanCardHandle />
				One
			</OneCard>,
		)

		expect(bySlot(container, 'kanban-column-body')).not.toHaveAttribute('data-disabled')
	})

	it('marks the column group disabled for AT only when the board is disabled', () => {
		const card = (
			<>
				<KanbanCardHandle />
				One
			</>
		)

		const { container, rerender } = renderUI(<OneCard disabled>{card}</OneCard>)

		// WCAG 1.4.3 exempts the dimmed text of an inactive component, and axe
		// reads the state from the group.
		expect(bySlot(container, 'kanban-column')).toHaveAttribute('aria-disabled', 'true')

		rerender(<OneCard>{card}</OneCard>)

		expect(bySlot(container, 'kanban-column')).not.toHaveAttribute('aria-disabled')

		rerender(<OneCard interactive={false}>{card}</OneCard>)

		expect(bySlot(container, 'kanban-column')).not.toHaveAttribute('aria-disabled')
	})

	it('marks cards interactive, and puts the drag role on the handle, not on the card', () => {
		const { container } = renderUI(<Board onReorder={() => {}} />)

		const card = getSlot(container, 'kanban-card')

		expect(card).not.toHaveAttribute('data-disabled')

		expect(card).not.toHaveAttribute('data-readonly')

		// The card has no role over its content and no tab stop.
		expect(card).not.toHaveAttribute('aria-label')

		expect(card).not.toHaveAttribute('role')

		expect(card).not.toHaveAttribute('aria-roledescription')

		expect(card).not.toHaveAttribute('tabindex')

		// The handle is a native button named from the card content, and dnd-kit
		// gives it the role description and the instructions.
		const handle = screen.getByRole('button', { name: 'Move One' })

		expect(handle).toBe(getHandle(container, '1'))

		expect(handle.tagName).toBe('BUTTON')

		expect(handle).not.toHaveAttribute('role')

		expect(handle).toHaveAttribute('aria-roledescription')

		expect(handle).toHaveAttribute('aria-describedby')
	})

	it('keeps the role and the name of a control inside an interactive card', async () => {
		const { container } = renderUI(
			<OneCard label="Todo" card={{ 'aria-label': 'One' }}>
				<KanbanCardHandle />
				One
				<button type="button">Edit</button>
				<a href="#one">Open</a>
			</OneCard>,
		)

		expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()

		expect(screen.getByRole('link', { name: 'Open' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Move One' })).toBeInTheDocument()

		const results = await axe(container)

		expect(results.violations).toEqual([])
	})

	it('holds a handle inside a Fragment at the start edge, out of the content column', () => {
		const { container } = renderUI(
			<OneCard label="Todo" card={{ 'aria-label': 'One' }}>
				<Fragment key="body">
					<KanbanCardHandle />
					One
				</Fragment>
			</OneCard>,
		)

		const card = bySlot(container, 'kanban-card')

		const handle = screen.getByRole('button', { name: 'Move One' })

		// The menu wraps the handle in a span with no box.
		expect(card?.firstElementChild?.firstElementChild).toBe(handle)

		expect(bySlot(container, 'kanban-card-content')).toHaveTextContent('One')

		expect(bySlot(container, 'kanban-card-content')).not.toContainElement(handle)
	})

	it('opens no content column for a card that holds only a handle and an empty slot', () => {
		const { container } = renderUI(
			<OneCard label="Todo" card={{ 'aria-label': 'One' }}>
				<KanbanCardHandle />
				{false}
				{null}
			</OneCard>,
		)

		expect(container.querySelector('[data-slot="kanban-card-content"]')).toBeNull()
	})

	it('names the handle from its own aria-label', () => {
		renderUI(
			<OneCard>
				<KanbanCardHandle aria-label="Move the first card" />
				One
			</OneCard>,
		)

		const handle = screen.getByRole('button', { name: 'Move the first card' })

		expect(handle).not.toHaveAttribute('aria-labelledby')
	})

	it('gives a consumer id to the handle, and names the handle through it', () => {
		renderUI(
			<OneCard card={{ id: 'card-one' }}>
				<KanbanCardHandle id="handle-one" />
				One
			</OneCard>,
		)

		const handle = screen.getByRole('button', { name: 'Move One' })

		expect(handle).toHaveAttribute('id', 'handle-one')

		expect(handle).toHaveAttribute('aria-labelledby', 'handle-one-label card-one')
	})

	it('renders no handle on a read-only board', () => {
		const { container } = renderUI(
			<OneCard interactive={false}>
				<KanbanCardHandle />
				One
			</OneCard>,
		)

		expect(bySlot(container, 'kanban-card-handle')).toBeNull()

		expect(screen.queryByRole('button')).toBeNull()
	})

	it('renders the handle as a disabled picture on a disabled board', () => {
		const { container } = renderUI(
			<OneCard disabled>
				<KanbanCardHandle />
				One
			</OneCard>,
		)

		const handle = getSlot(container, 'kanban-card-handle')

		expect(handle.tagName).toBe('SPAN')

		expect(handle).toHaveAttribute('aria-hidden', 'true')

		expect(handle).toHaveAttribute('data-disabled')

		expect(screen.queryByRole('button')).toBeNull()
	})

	it('warns when an interactive card holds no handle', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderUI(<OneCard>One</OneCard>)

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('holds no <KanbanCardHandle>'))
	})

	it('honors a custom aria-label on an interactive card, and names the handle from it', () => {
		const { container } = renderUI(
			<OneCard card={{ 'aria-label': 'Card One' }}>
				<KanbanCardHandle />
				One
			</OneCard>,
		)

		// The card has no role, so its list item carries the name.
		expect(screen.getByRole('listitem', { name: 'Card One' })).toBe(
			getSlot(container, 'kanban-card-item'),
		)

		expect(getSlot(container, 'kanban-card')).not.toHaveAttribute('aria-label')

		expect(screen.getByRole('button', { name: 'Move Card One' })).toBe(
			getSlot(container, 'kanban-card-handle'),
		)
	})

	it('names a read-only card as a list item of its column body', () => {
		const { container } = renderUI(
			<OneCard interactive={false} card={{ 'aria-label': 'Card One' }}>
				One
			</OneCard>,
		)

		// Each card is a `Card` inside a list item, and the list item takes the name.
		const item = getSlot(container, 'kanban-card').closest('li')

		expect(item).toHaveAttribute('aria-label', 'Card One')

		expect(item?.parentElement).toBe(bySlot(container, 'kanban-column-body'))

		expect(bySlot(container, 'kanban-column-body')?.tagName).toBe('UL')
	})

	it('names a disabled card, and leaves no ARIA result for axe to review', async () => {
		const { container } = renderUI(
			<OneCard disabled label="Todo" card={{ 'aria-label': 'Card One' }}>
				One
			</OneCard>,
		)

		expect(bySlot(container, 'kanban-card')?.closest('li')).toHaveAttribute(
			'aria-label',
			'Card One',
		)

		// A name on an element with no role reads as "incomplete", not as a
		// violation, so the check reads both result types.
		const results = await axe(container)

		expect(results.violations).toEqual([])

		expect(results.incomplete.map((result) => result.id)).not.toContain('aria-prohibited-attr')
	})

	it('lists the cards of an interactive body in li items, and keeps an empty body out of a list', () => {
		const { container } = renderUI(
			<OneCard>
				<KanbanCardHandle />
				One
			</OneCard>,
		)

		const list = screen.getByRole('list')

		expect(list).toBe(bySlot(container, 'kanban-column-body'))

		const [item] = within(list).getAllByRole('listitem')

		// The handle button is inside the list item, and the card is not a button.
		expect(within(present(item, 'listitem')).getByRole('button', { name: 'Move One' })).toBe(
			bySlot(container, 'kanban-card-handle'),
		)

		expect(bySlot(container, 'kanban-card')).not.toHaveAttribute('role')

		const empty = renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				<KanbanColumn value="todo">
					<KanbanColumnBody empty="No cards" />
				</KanbanColumn>
			</Kanban>,
		)

		expect(bySlot(empty.container, 'kanban-column-body')?.tagName).toBe('DIV')

		expect(empty.container.querySelector('ul, li')).toBeNull()
	})

	it('marks an interactive card as lifted on Space, and clears it when the handle blurs', () => {
		const { container } = renderUI(<Board onReorder={() => {}} />)

		const card = getSlot(container, 'kanban-card')

		const handle = liftedCard(container, '1')

		expect(card).toHaveAttribute('data-lifted')

		expect(handle).toBePressed()

		fireEvent.blur(handle)

		expect(card).not.toHaveAttribute('data-lifted')

		expect(handle).not.toHaveAttribute('aria-pressed')
	})
})

describe('KanbanColumnBody', () => {
	// Conditional card slots that are all false render nothing. The body must
	// count rendered children, not slots, so the placeholder shows and the
	// read-only list role drops.
	// Both cards are items of the column, so a rendered pair names no stray card.
	const pairColumns: Column[] = [
		{
			id: 'todo',
			title: 'Todo',
			items: [
				{ id: '1', title: 'One' },
				{ id: '2', title: 'Two' },
			],
		},
	]

	function EmptyBody({ show, pair }: { show: boolean; pair: boolean }) {
		return (
			<Kanban columns={pairColumns} getKey={(item: Item) => item.id} aria-label="Board">
				<KanbanColumn value="todo">
					{pair ? (
						<KanbanColumnBody empty="No cards">
							{show && <KanbanCard value="1">One</KanbanCard>}
							{show && <KanbanCard value="2">Two</KanbanCard>}
						</KanbanColumnBody>
					) : (
						<KanbanColumnBody empty="No cards">
							{show && <KanbanCard value="1">One</KanbanCard>}
						</KanbanColumnBody>
					)}
				</KanbanColumn>
			</Kanban>
		)
	}

	it.each([
		['two false slots', true],
		['one false slot', false],
	])('shows the empty placeholder for %s', (_name, pair) => {
		const { container } = renderUI(<EmptyBody show={false} pair={pair} />)

		expect(screen.getByText('No cards')).toBeInTheDocument()

		expect(bySlot(container, 'kanban-column-body')?.tagName).toBe('DIV')
	})

	it('keeps the list for a rendered slot on a read-only board', () => {
		const { container } = renderUI(<EmptyBody show pair />)

		expect(screen.queryByText('No cards')).not.toBeInTheDocument()

		expect(bySlot(container, 'kanban-column-body')?.tagName).toBe('UL')
	})

	it('renders nothing when the column is empty and no fallback is provided', () => {
		const { container } = renderUI(
			<Kanban
				columns={[{ id: 'x', title: 'X', items: [] }]}
				getKey={(i: Item) => i.id}
				aria-label="Board"
			>
				<KanbanColumn value="x">
					<KanbanColumnBody />
				</KanbanColumn>
			</Kanban>,
		)

		const body = bySlot(container, 'kanban-column-body')

		expect(body).toBeInTheDocument()

		// No fallback supplied → no children rendered.
		expect(body?.children).toHaveLength(0)
	})
})

// Keyboard drag-and-drop: Space lifts a card, then arrows reorder it within
// and across columns, while un-lifted arrows move focus only.
// Reorders surface through onReorder.
describe('Kanban keyboard reorder', () => {
	const itemIds = (next: Column[], columnId: string) =>
		next.find((column) => column.id === columnId)?.items.map((item) => item.id)

	it('moves focus between cards with arrow keys when no card is lifted', () => {
		const { container } = renderUI(<KeyboardBoard />)

		act(() => getHandle(container, 'a').focus())

		fireEvent.keyDown(getHandle(container, 'a'), { key: 'ArrowDown' })

		expect(document.activeElement).toBe(getHandle(container, 'b'))

		fireEvent.keyDown(getHandle(container, 'b'), { key: 'ArrowRight' })

		expect(document.activeElement).toBe(getHandle(container, 'd'))
	})

	it('brackets a keyboard lift with onReorderStart and onReorderEnd, around its moves', () => {
		const log: string[] = []

		const { container } = renderUI(
			<KeyboardBoard
				onReorder={(_next, { key }) => log.push(`reorder ${key}`)}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
			/>,
		)

		const handle = liftedCard(container)

		fireEvent.keyDown(handle, { key: 'ArrowDown' })

		fireEvent.keyDown(handle, { key: 'Enter' })

		expect(log).toEqual(['start a', 'reorder a', 'end a'])
	})

	it('ends a keyboard lift when the board unmounts, and keeps its moves', () => {
		const log: string[] = []

		const { container, unmount } = renderUI(
			<KeyboardBoard
				onReorder={(_next, { key }) => log.push(`reorder ${key}`)}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
			/>,
		)

		fireEvent.keyDown(liftedCard(container), { key: 'ArrowDown' })

		unmount()

		expect(log).toEqual(['start a', 'reorder a', 'end a'])
	})

	// The app owns `columns`, so it can drop a card while the keyboard lifts it.
	it('ends the lift of a card that the app removes, and focuses the board', async () => {
		const log: string[] = []

		const Board = ({ cols, disabled }: { cols: Column[]; disabled?: boolean }) => (
			<Kanban
				columns={cols}
				getKey={(item: Item) => item.id}
				aria-label="Board"
				onReorder={vi.fn()}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
				disabled={disabled}
			>
				{cols.map((column) => (
					<KanbanColumn key={column.id} value={column.id} aria-label={column.title}>
						<KanbanColumnBody>
							{column.items.map((item) => (
								<KanbanCard key={item.id} value={item.id}>
									<KanbanCardHandle />
									{item.title}
								</KanbanCard>
							))}
						</KanbanColumnBody>
					</KanbanColumn>
				))}
			</Kanban>
		)

		const { container, rerender } = renderUI(<Board cols={keyboardColumns} />)

		liftedCard(container)

		const without = keyboardColumns.map((column) => ({
			...column,
			items: column.items.filter((item) => item.id !== 'a'),
		}))

		rerender(<Board cols={without} />)

		expect(log).toEqual(['start a', 'end a'])

		await waitFor(() => expect(document.activeElement).toBe(getSlot(container, 'kanban')))
	})

	it('focuses the board when it turns disabled under a focused handle', async () => {
		const { container, rerender } = renderUI(<KeyboardBoard />)

		act(() => getHandle(container, 'a').focus())

		rerender(<KeyboardBoard disabled />)

		await waitFor(() => expect(document.activeElement).toBe(getSlot(container, 'kanban')))
	})

	it('reorders within the column when a lifted card is moved down', () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<KeyboardBoard onReorder={onReorder} />)

		const handle = liftedCard(container)

		expect(getCard(container, 'a')).toHaveAttribute('data-lifted')

		fireEvent.keyDown(handle, { key: 'ArrowDown' })

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(itemIds(onReorder.mock.calls[0]?.[0], 'todo')).toEqual(['b', 'a', 'c'])
	})

	it.each([
		['the first slot with Home', 'c', 'Home', ['c', 'a', 'b']],
		['the last slot with End', 'a', 'End', ['b', 'c', 'a']],
	])('moves a lifted card to %s', (_name, id, key, expected) => {
		const onReorder = vi.fn()

		const { container } = renderUI(<KeyboardBoard onReorder={onReorder} />)

		fireEvent.keyDown(liftedCard(container, id), { key })

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(itemIds(onReorder.mock.calls[0]?.[0], 'todo')).toEqual(expected)
	})

	it('moves a lifted card into the next column with ArrowRight', () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<KeyboardBoard onReorder={onReorder} />)

		const handle = liftedCard(container)

		fireEvent.keyDown(handle, { key: 'ArrowRight' })

		const next = onReorder.mock.calls[0]?.[0]

		expect(onReorder.mock.calls[0]?.[1]).toEqual({
			key: 'a',
			from: 0,
			to: 1,
			fromColumn: 'todo',
			toColumn: 'done',
		})

		expect(itemIds(next, 'todo')).toEqual(['b', 'c'])

		expect(itemIds(next, 'done')).toEqual(['d', 'a'])
	})

	// The columns follow the reading order, so ArrowLeft goes to the next column
	// in a right-to-left layout.
	describe('in a right-to-left layout', () => {
		it('moves the focus to the next column with ArrowLeft', () => {
			const { container } = renderUI(
				<div dir="rtl">
					<KeyboardBoard />
				</div>,
			)

			act(() => getHandle(container, 'a').focus())

			fireEvent.keyDown(getHandle(container, 'a'), { key: 'ArrowLeft' })

			expect(document.activeElement).toBe(getHandle(container, 'd'))

			fireEvent.keyDown(getHandle(container, 'd'), { key: 'ArrowRight' })

			expect(document.activeElement).toBe(getHandle(container, 'a'))
		})

		it('moves a lifted card into the next column with ArrowLeft', () => {
			const onReorder = vi.fn()

			const { container } = renderUI(
				<div dir="rtl">
					<KeyboardBoard onReorder={onReorder} />
				</div>,
			)

			fireEvent.keyDown(liftedCard(container), { key: 'ArrowLeft' })

			const next = onReorder.mock.calls[0]?.[0]

			expect(itemIds(next, 'todo')).toEqual(['b', 'c'])

			expect(itemIds(next, 'done')).toEqual(['d', 'a'])
		})
	})

	it('drops a lifted card on Escape without reordering', () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<KeyboardBoard onReorder={onReorder} />)

		const handle = liftedCard(container)

		expect(getCard(container, 'a')).toHaveAttribute('data-lifted')

		fireEvent.keyDown(handle, { key: 'Escape' })

		expect(getCard(container, 'a')).not.toHaveAttribute('data-lifted')

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('ignores arrow keys held with a modifier', () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<KeyboardBoard onReorder={onReorder} />)

		const handle = getHandle(container, 'a')

		act(() => handle.focus())

		fireEvent.keyDown(handle, { key: 'ArrowDown', shiftKey: true })

		expect(document.activeElement).toBe(handle)

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('moves no card from the keyboard in a locked scope', () => {
		const onReorder = vi.fn()

		const { container, rerender } = renderUI(
			<ControlScope locked={false}>
				<KeyboardBoard onReorder={onReorder} />
			</ControlScope>,
		)

		// A lift that the lock finds ends, so the next arrow moves no card.
		const handle = liftedCard(container)

		rerender(
			<ControlScope locked>
				<KeyboardBoard onReorder={onReorder} />
			</ControlScope>,
		)

		expect(handle).toHaveAttribute('aria-disabled', 'true')

		expect(handle).not.toBeDisabled()

		fireEvent.keyDown(handle, { key: 'ArrowDown' })

		fireEvent.keyDown(handle, { key: ' ' })

		fireEvent.keyDown(handle, { key: 'ArrowDown' })

		// The arrows still move the focus between the cards, and no card moves.
		expect(onReorder).not.toHaveBeenCalled()
	})

	it('leaves Space and arrow keys to a control inside a card', () => {
		const { container } = renderUI(
			<OneCard>
				<KanbanCardHandle />
				<input aria-label="Note" />
			</OneCard>,
		)

		const input = screen.getByRole('textbox', { name: 'Note' })

		input.focus()

		expect(fireEvent.keyDown(input, { key: ' ' })).toBe(true)

		expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true)

		expect(getSlot(container, 'kanban-card')).not.toHaveAttribute('data-lifted')

		expect(document.activeElement).toBe(input)
	})
})

describe('Kanban drag instructions', () => {
	it('describes the lift keys of the board, not the keys of dnd-kit', () => {
		const { container } = renderUI(<KeyboardBoard />)

		const handle = getHandle(container, 'a')

		const instructions = ariaTarget(handle, 'aria-describedby')

		expect(instructions).toHaveTextContent(intlEn.formatMessage(sortableMessages.liftInstructions))
	})
})

describe('Kanban keyboard announcements', () => {
	// Dependent keydowns fire synchronously (each fireEvent is act-flushed) so the
	// lifted state can't be lost to an `await` yielding mid-sequence; only the
	// final message is awaited.
	it('announces the card name, column, and position on lift', async () => {
		liftedCard(renderUI(<KeyboardBoard />).container)

		// The floating mock of jsdom puts the tooltip of the handle inside the card,
		// so the name holds more than "A". The browser suite reads the whole text.
		await expectAnnouncement(/^Picked up .*A, position 1 of 3 in Todo/, 'assertive')
	})

	it('announces the new position on a within-column move', async () => {
		const handle = liftedCard(renderUI(<KeyboardBoard />).container)

		fireEvent.keyDown(handle, { key: 'ArrowDown' })

		await expectAnnouncement('A moved to position 2 of 3 in Todo', 'assertive')
	})

	it('announces a cross-column move with the target column name', async () => {
		const handle = liftedCard(renderUI(<KeyboardBoard />).container)

		fireEvent.keyDown(handle, { key: 'ArrowRight' })

		await expectAnnouncement('A moved to position 2 of 2 in Done', 'assertive')
	})

	it('announces the drop', async () => {
		const handle = liftedCard(renderUI(<KeyboardBoard />).container)

		fireEvent.keyDown(handle, { key: 'Enter' })

		await expectAnnouncement('Dropped A, position 1 of 3 in Todo', 'assertive')
	})
})

describe('KanbanColumn naming', () => {
	it('names the column group from its title when no aria-label is given', () => {
		renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				{columns.map((column) => (
					<KanbanColumn key={column.id} value={column.id}>
						<KanbanColumnHeader>
							<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
						</KanbanColumnHeader>
					</KanbanColumn>
				))}
			</Kanban>,
		)

		// The group's aria-labelledby resolves to the rendered title.
		expect(screen.getByRole('group', { name: 'Todo' })).toBeInTheDocument()

		expect(screen.getByRole('group', { name: 'Done' })).toBeInTheDocument()
	})

	it('adds no region landmark for a column, so the board is the one region', () => {
		renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				{columns.map((column) => (
					<KanbanColumn key={column.id} value={column.id}>
						<KanbanColumnHeader>
							<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
						</KanbanColumnHeader>
					</KanbanColumn>
				))}
			</Kanban>,
		)

		expect(
			screen.getAllByRole('region').map((region) => region.getAttribute('aria-label')),
		).toEqual(['Board'])
	})

	it('renders the title as a level 3 heading, or at the level that it is given', () => {
		renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				<KanbanColumn value="todo">
					<KanbanColumnHeader>
						<KanbanColumnTitle>Todo</KanbanColumnTitle>
					</KanbanColumnHeader>
				</KanbanColumn>
				<KanbanColumn value="done">
					<KanbanColumnHeader>
						<KanbanColumnTitle level={2}>Done</KanbanColumnTitle>
					</KanbanColumnHeader>
				</KanbanColumn>
			</Kanban>,
		)

		expect(screen.getByRole('heading', { level: 3, name: 'Todo' })).toBeInTheDocument()

		expect(screen.getByRole('heading', { level: 2, name: 'Done' })).toBeInTheDocument()
	})

	it('gives the native attributes and the ref of the title to its heading', () => {
		const ref = createRef<HTMLHeadingElement>()

		renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				<KanbanColumn value="todo">
					<KanbanColumnHeader>
						<KanbanColumnTitle ref={ref} title="Todo lane" data-lane="todo">
							Todo
						</KanbanColumnTitle>
					</KanbanColumnHeader>
				</KanbanColumn>
			</Kanban>,
		)

		const heading = screen.getByRole('heading', { name: 'Todo' })

		expect(ref.current).toBe(heading)

		expect(heading).toHaveAttribute('title', 'Todo lane')

		expect(heading).toHaveAttribute('data-lane', 'todo')

		expect(screen.getByRole('group', { name: 'Todo' })).toBeLabelledBy(heading)
	})

	it('omits aria-labelledby when no title is rendered, so it never dangles', () => {
		const { container } = renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				{columns.map((column) => (
					<KanbanColumn key={column.id} value={column.id} />
				))}
			</Kanban>,
		)

		const sections = container.querySelectorAll('[data-slot="kanban-column"]')

		expect(sections).toHaveLength(2)

		for (const section of sections) {
			expect(section).not.toHaveAttribute('aria-labelledby')
		}
	})

	it('keeps the title ids of two boards with the same column keys apart', () => {
		const board = (label: string) => (
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label={label}>
				{columns.map((column) => (
					<KanbanColumn key={column.id} value={column.id}>
						<KanbanColumnHeader>
							<KanbanColumnTitle>{`${label} ${column.title}`}</KanbanColumnTitle>
						</KanbanColumnHeader>
					</KanbanColumn>
				))}
			</Kanban>
		)

		renderUI(
			<>
				{board('First')}
				{board('Second')}
			</>,
		)

		const ids = allBySlot(document.body, 'kanban-column-title').map((title) => title.id)

		expect(new Set(ids).size).toBe(ids.length)

		expect(screen.getByRole('group', { name: 'Second Todo' })).toBeInTheDocument()
	})
})

describe('Kanban key joins', () => {
	// The board takes data and structure apart and joins them by key, which
	// nothing in the type enforces. Both halves warn.
	it('warns when a column key names no column in the data', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				<KanbanColumn value="nope" />
			</Kanban>,
		)

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('names no column'))
	})

	it('warns when a card key names no item in its column', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				<KanbanColumn value="todo">
					<KanbanCard value="nope">Ghost</KanbanCard>
				</KanbanColumn>
			</Kanban>,
		)

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('names no item'))
	})
})

describe('KanbanCardSkeleton', () => {
	it('hides its card from assistive technology and draws two lines', () => {
		const { container } = renderUI(<KanbanCardSkeleton />)

		const root = present(container.firstElementChild, 'skeleton')

		expect(root).toHaveAttribute('aria-hidden', 'true')

		expect(allBySlot(container, 'placeholder')).toHaveLength(2)
	})

	it('renders a list item, so it is a valid child of the list of a real column', () => {
		const { container } = renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				<KanbanColumn value="todo" aria-label="Todo">
					<KanbanColumnBody>
						<KanbanCardSkeleton />
						<KanbanCardSkeleton />
					</KanbanColumnBody>
				</KanbanColumn>
			</Kanban>,
		)

		const body = getSlot(container, 'kanban-column-body')

		expect(body.tagName).toBe('UL')

		expect([...body.children].map((child) => child.tagName)).toEqual(['LI', 'LI'])
	})

	// A skeleton is an `aria-hidden` item. Thus a body that holds only
	// skeletons hides its list, and AT finds no empty list.
	it('hides a body that holds only skeletons from the accessibility tree', () => {
		renderUI(
			<Kanban
				columns={[{ id: 'todo', title: 'Todo', items: [] }]}
				getKey={(item: Item) => item.id}
				aria-label="Board"
			>
				<KanbanColumn value="todo" aria-label="Todo">
					<KanbanColumnBody>
						<KanbanCardSkeleton />
						<KanbanCardSkeleton />
					</KanbanColumnBody>
				</KanbanColumn>
			</Kanban>,
		)

		expect(screen.queryAllByRole('list')).toHaveLength(0)
	})

	it('keeps the list of a body with cards and skeletons, and counts only the cards', () => {
		renderUI(
			<Kanban columns={columns} getKey={(item: Item) => item.id} aria-label="Board">
				<KanbanColumn value="todo" aria-label="Todo">
					<KanbanColumnBody>
						<KanbanCard value="1">One</KanbanCard>
						<KanbanCardSkeleton />
					</KanbanColumnBody>
				</KanbanColumn>
			</Kanban>,
		)

		const list = screen.getByRole('list')

		expect(within(list).getAllByRole('listitem')).toHaveLength(1)
	})
})

describe('the move menu of KanbanCardHandle', () => {
	function MenuBoard({
		onReorder,
		columns = keyboardColumns,
		named = true,
		disabled,
		onReorderStart,
		onReorderEnd,
	}: {
		onReorderStart?: (key: string) => void
		onReorderEnd?: (key: string) => void
		onReorder?: (next: Column[], detail: KanbanReorderDetail) => void
		columns?: Column[]
		disabled?: boolean
		/** Whether each column takes an `aria-label`. */
		named?: boolean
	} = {}) {
		const [cols, setCols] = useState(columns)

		return (
			<Kanban
				columns={cols}
				getKey={(item: Item) => item.id}
				aria-label="Board"
				disabled={disabled}
				onReorder={
					onReorder &&
					((next: Column[], detail: KanbanReorderDetail) => {
						setCols(next)

						onReorder(next, detail)
					})
				}
				onReorderStart={onReorderStart}
				onReorderEnd={onReorderEnd}
			>
				{cols.map((column) => (
					<KanbanColumn
						key={column.id}
						value={column.id}
						aria-label={named ? column.title : undefined}
					>
						<KanbanColumnBody empty="Empty">
							{column.items.map((item) => (
								<KanbanCard key={item.id} value={item.id}>
									<KanbanCardHandle />
									{item.title}
								</KanbanCard>
							))}
						</KanbanColumnBody>
					</KanbanColumn>
				))}
			</Kanban>
		)
	}

	// A press through `userEvent` also arms the sensor of dnd-kit, which keeps a
	// listener for 50 ms. The browser suite presses the handle with a real pointer
	// (`floating-ui/kanban-move-menu.test.tsx`).
	async function openMenu(container: HTMLElement, card: string) {
		const user = setupUser()

		fireEvent.click(getSlot(getCard(container, card), 'kanban-card-handle'))

		return user
	}

	it('offers the moves of the card', async () => {
		const { container } = renderUI(<MenuBoard onReorder={vi.fn()} />)

		await openMenu(container, 'a')

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Move down',
			'Move to bottom',
			'Move to “Done”',
		])
	})

	it('offers both directions and both ends to a card between two cards', async () => {
		const { container } = renderUI(<MenuBoard onReorder={vi.fn()} />)

		await openMenu(container, 'b')

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Move up',
			'Move down',
			'Move to top',
			'Move to bottom',
			'Move to “Done”',
		])
	})

	it.each([
		['c', 'Move to top', ['c', 'a', 'b'], { from: 2, to: 0 }],
		['a', 'Move to bottom', ['b', 'c', 'a'], { from: 0, to: 2 }],
		['a', 'Move down', ['b', 'a', 'c'], { from: 0, to: 1 }],
	])('moves the card %s with "%s"', async (card, name, order, move) => {
		const onReorder = vi.fn()

		const { container } = renderUI(<MenuBoard onReorder={onReorder} />)

		const user = await openMenu(container, card)

		await user.click(screen.getByRole('menuitem', { name }))

		const next = onReorder.mock.lastCall?.[0] as Column[]

		expect(next[0]?.items.map((item) => item.id)).toEqual(order)

		expect(onReorder.mock.lastCall?.[1]).toEqual({
			key: card,
			...move,
			fromColumn: 'todo',
			toColumn: 'todo',
		})
	})

	it('keeps a column apart from a place that its id names', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {})

		const columns = keyboardColumns.map((column) =>
			column.id === 'done' ? { ...column, id: 'last' } : column,
		)

		const { container } = renderUI(<MenuBoard onReorder={vi.fn()} columns={columns} />)

		await openMenu(container, 'a')

		expect(screen.getByRole('menuitem', { name: 'Move to “Done”' })).toBeInTheDocument()

		expect(error).not.toHaveBeenCalled()
	})

	// The floating mock of jsdom renders the menu inside the card, so the name of
	// the card would hold the menu items. The browser suite reads the announcement.
	it('moves the card to the end of another column', async () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<MenuBoard onReorder={onReorder} />)

		const user = await openMenu(container, 'a')

		await user.click(screen.getByRole('menuitem', { name: 'Move to “Done”' }))

		const next = onReorder.mock.lastCall?.[0] as Column[]

		expect(next.map((column) => column.items.map((item) => item.id))).toEqual([
			['b', 'c'],
			['d', 'a'],
		])

		expect(onReorder.mock.lastCall?.[1]).toEqual({
			key: 'a',
			from: 0,
			to: 1,
			fromColumn: 'todo',
			toColumn: 'done',
		})
	})

	it('fires no onReorderStart or onReorderEnd for a move from the menu', async () => {
		const onReorderStart = vi.fn()

		const onReorderEnd = vi.fn()

		const { container } = renderUI(
			<MenuBoard onReorder={vi.fn()} onReorderStart={onReorderStart} onReorderEnd={onReorderEnd} />,
		)

		const user = await openMenu(container, 'b')

		await user.click(screen.getByRole('menuitem', { name: 'Move up' }))

		expect(onReorderStart).not.toHaveBeenCalled()

		expect(onReorderEnd).not.toHaveBeenCalled()
	})

	it('moves the card one place in its column', async () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<MenuBoard onReorder={onReorder} />)

		const user = await openMenu(container, 'b')

		await user.click(screen.getByRole('menuitem', { name: 'Move up' }))

		const next = onReorder.mock.lastCall?.[0] as Column[]

		expect(next[0]?.items.map((item) => item.id)).toEqual(['b', 'a', 'c'])
	})

	it('renders nothing on a board that cannot reorder', () => {
		const { container } = renderUI(<MenuBoard />)

		expect(bySlot(container, 'kanban-card-handle')).toBeNull()
	})

	it('shows a picture with no button on a disabled board', () => {
		const { container } = renderUI(<MenuBoard onReorder={vi.fn()} disabled />)

		const handle = getSlot(getCard(container, 'a'), 'kanban-card-handle')

		expect(handle.tagName).toBe('SPAN')

		expect(handle).toHaveAttribute('aria-hidden', 'true')
	})

	it('moves no card from a menu that stays open while a lock arrives', async () => {
		const onReorder = vi.fn()

		const { container, rerender } = renderUI(
			<ControlScope locked={false}>
				<MenuBoard onReorder={onReorder} />
			</ControlScope>,
		)

		const user = await openMenu(container, 'a')

		rerender(
			<ControlScope locked>
				<MenuBoard onReorder={onReorder} />
			</ControlScope>,
		)

		await user.click(screen.getByRole('menuitem', { name: 'Move to “Done”' }))

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('names a column with no name by its position', async () => {
		const { container } = renderUI(<MenuBoard onReorder={vi.fn()} named={false} />)

		await openMenu(container, 'a')

		expect(screen.getByRole('menuitem', { name: 'Move to “Column 2”' })).toBeInTheDocument()
	})

	it('shows one disabled item for a card with no place to move to', async () => {
		const [first] = keyboardColumns

		const only = first?.items[0]

		if (!first || !only) throw new Error('the fixture has no first card')

		const { container } = renderUI(
			<MenuBoard onReorder={vi.fn()} columns={[{ ...first, items: [only] }]} />,
		)

		await openMenu(container, only.id)

		const items = screen.getAllByRole('menuitem')

		expect(items.map((item) => item.textContent)).toEqual(['No move'])

		expect(items[0]).toHaveAttribute('aria-disabled', 'true')
	})
})

/** Three columns, a card in the first, and a limit of one card on the second. */
const threeColumns: Column[] = [
	{ id: 'todo', title: 'Todo', items: [{ id: 'a', title: 'A' }] },
	{ id: 'doing', title: 'Doing', items: [{ id: 'b', title: 'B' }] },
	{ id: 'done', title: 'Done', items: [] },
]

function FullBoard({
	initial = threeColumns,
	canMove,
	onReorder,
	onColumnReorder,
	disabled,
	label,
}: {
	initial?: Column[]
	canMove?: (item: Item, move: KanbanMove<Column>) => boolean
	onReorder?: (next: Column[]) => void
	onColumnReorder?: (next: Column[], detail: { from: number; to: number }) => void
	disabled?: boolean
	/** The `aria-label` of each column handle. */
	label?: string
}) {
	const [cols, setCols] = useState(initial)

	return (
		<Kanban
			columns={cols}
			getKey={(item: Item) => item.id}
			aria-label="Board"
			canMove={canMove}
			disabled={disabled}
			onReorder={(next) => {
				setCols(next)

				onReorder?.(next)
			}}
			onColumnReorder={
				onColumnReorder &&
				((next, detail) => {
					setCols(next)

					onColumnReorder(next, detail)
				})
			}
		>
			{cols.map((column) => (
				<KanbanColumn key={column.id} value={column.id}>
					<KanbanColumnHeader>
						<KanbanColumnHandle aria-label={label} />
						<KanbanColumnTitle>{column.title}</KanbanColumnTitle>
					</KanbanColumnHeader>
					<KanbanColumnBody empty="Empty">
						{column.items.map((item) => (
							<KanbanCard key={item.id} value={item.id}>
								<KanbanCardHandle />
								{item.title}
							</KanbanCard>
						))}
					</KanbanColumnBody>
				</KanbanColumn>
			))}
		</Kanban>
	)
}

const getColumn = (root: HTMLElement, id: string) =>
	present(
		root.querySelector<HTMLElement>(`[data-slot="kanban-column"][data-column-id="${id}"]`),
		`column ${id}`,
	)

describe('Kanban canMove', () => {
	const oneEach = (_item: Item, { to }: KanbanMove<Column>) => to.items.length < 1

	it('steps a lifted card past a column that refuses it, and back to its start', () => {
		const onReorder = vi.fn()

		// The rule refuses each move into the first column too, so only the start
		// of the lift lets the card go back.
		const { container } = renderUI(
			<FullBoard canMove={(_item, { to }) => to.id === 'done'} onReorder={onReorder} />,
		)

		liftedCard(container)

		fireEvent.keyDown(getHandle(container, 'a'), { key: 'ArrowRight' })

		expect(getColumn(container, 'done')).toContainElement(getCard(container, 'a') as HTMLElement)

		fireEvent.keyDown(getHandle(container, 'a'), { key: 'ArrowLeft' })

		expect(getColumn(container, 'todo')).toContainElement(getCard(container, 'a') as HTMLElement)

		expect(onReorder).toHaveBeenCalledTimes(2)
	})

	it('gives the rule the column of the lift start, also after a step', () => {
		const canMove = vi.fn((_item: Item, _move: KanbanMove<Column>) => true)

		const { container } = renderUI(<FullBoard canMove={canMove} />)

		liftedCard(container)

		fireEvent.keyDown(getHandle(container, 'a'), { key: 'ArrowRight' })

		canMove.mockClear()

		fireEvent.keyDown(getHandle(container, 'a'), { key: 'ArrowRight' })

		expect(canMove).toHaveBeenCalled()

		expect(new Set(canMove.mock.calls.map(([, { from }]) => from.id))).toEqual(new Set(['todo']))
	})

	it('disables the menu item of a column that refuses the card', () => {
		const { container } = renderUI(<FullBoard canMove={oneEach} />)

		fireEvent.click(getHandle(container, 'a'))

		expect(screen.getByRole('menuitem', { name: 'Move to “Doing”' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)

		expect(screen.getByRole('menuitem', { name: 'Move to “Done”' })).not.toHaveAttribute(
			'aria-disabled',
			'true',
		)
	})

	it('moves no card when the rule changes under an open menu', async () => {
		let open = true

		const onReorder = vi.fn()

		const { container } = renderUI(<FullBoard canMove={() => open} onReorder={onReorder} />)

		const user = setupUser()

		fireEvent.click(getHandle(container, 'a'))

		open = false

		await user.click(screen.getByRole('menuitem', { name: 'Move to “Done”' }))

		expect(onReorder).not.toHaveBeenCalled()
	})
})

describe('KanbanColumnHandle', () => {
	const getColumnHandle = (root: HTMLElement, id: string) =>
		getSlot<HTMLElement>(getColumn(root, id), 'kanban-column-handle')

	const order = (root: HTMLElement) =>
		allBySlot(root, 'kanban-column').map((column) => column.getAttribute('data-column-id'))

	/** Focuses the handle of the column of `id`, and lifts the column with Space. */
	const liftColumn = (root: HTMLElement, id: string) => {
		act(() => getColumnHandle(root, id).focus())

		fireEvent.keyDown(getColumnHandle(root, id), { key: ' ' })
	}

	it('is named after its column', () => {
		renderUI(<FullBoard onColumnReorder={vi.fn()} />)

		expect(screen.getByRole('button', { name: 'Move Todo' })).toBeInTheDocument()
	})

	it('takes its own aria-label', () => {
		renderUI(<FullBoard onColumnReorder={vi.fn()} label="Reorder" />)

		expect(screen.getAllByRole('button', { name: 'Reorder' })).toHaveLength(3)
	})

	it('moves a lifted column with the arrows, keeps its focus, and announces the move', async () => {
		const onColumnReorder = vi.fn()

		const { container } = renderUI(<FullBoard onColumnReorder={onColumnReorder} />)

		liftColumn(container, 'todo')

		expect(getColumn(container, 'todo')).toHaveAttribute('data-lifted')

		fireEvent.keyDown(getColumnHandle(container, 'todo'), { key: 'ArrowRight' })

		expect(order(container)).toEqual(['doing', 'todo', 'done'])

		expect(onColumnReorder.mock.lastCall?.[1]).toMatchObject({ from: 0, to: 1 })

		await waitFor(() => expect(getColumnHandle(container, 'todo')).toHaveFocus())

		await expectAnnouncement('Todo moved to position 2 of 3', 'assertive')
	})

	it('puts a lifted column back on Escape', () => {
		const { container } = renderUI(<FullBoard onColumnReorder={vi.fn()} />)

		liftColumn(container, 'todo')

		fireEvent.keyDown(getColumnHandle(container, 'todo'), { key: 'End' })

		expect(order(container)).toEqual(['doing', 'done', 'todo'])

		fireEvent.keyDown(getColumnHandle(container, 'todo'), { key: 'Escape' })

		expect(order(container)).toEqual(['todo', 'doing', 'done'])

		expect(getColumn(container, 'todo')).not.toHaveAttribute('data-lifted')
	})

	it('moves the column one step left with ArrowRight in a right-to-left layout', () => {
		const { container } = renderUI(
			<div dir="rtl">
				<FullBoard onColumnReorder={vi.fn()} />
			</div>,
		)

		liftColumn(container, 'doing')

		fireEvent.keyDown(getColumnHandle(container, 'doing'), { key: 'ArrowRight' })

		expect(order(container)).toEqual(['doing', 'todo', 'done'])
	})

	it('moves the column from its menu, which offers only the moves that change its place', async () => {
		const { container } = renderUI(<FullBoard onColumnReorder={vi.fn()} />)

		const user = setupUser()

		fireEvent.click(getColumnHandle(container, 'todo'))

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Move right',
			'Move to end',
		])

		await user.click(screen.getByRole('menuitem', { name: 'Move to end' }))

		expect(order(container)).toEqual(['doing', 'done', 'todo'])
	})

	it('names the menu moves by the side they go to in a right-to-left layout', async () => {
		const { container } = renderUI(
			<div dir="rtl">
				<FullBoard onColumnReorder={vi.fn()} />
			</div>,
		)

		const user = setupUser()

		fireEvent.click(getColumnHandle(container, 'todo'))

		await user.click(screen.getByRole('menuitem', { name: 'Move left' }))

		expect(order(container)).toEqual(['doing', 'todo', 'done'])
	})

	it('opens no menu while its column is lifted', () => {
		const { container } = renderUI(<FullBoard onColumnReorder={vi.fn()} />)

		liftColumn(container, 'todo')

		fireEvent.click(getColumnHandle(container, 'todo'))

		expect(screen.queryByRole('menuitem')).toBeNull()
	})

	it('runs a consumer onKeyDown before the lift, which can prevent it', () => {
		const { container } = renderUI(
			<Kanban
				columns={threeColumns}
				getKey={(item: Item) => item.id}
				onColumnReorder={() => {}}
				aria-label="Board"
			>
				<KanbanColumn value="todo" aria-label="Todo">
					<KanbanColumnHeader>
						<KanbanColumnHandle onKeyDown={(event) => event.preventDefault()} />
					</KanbanColumnHeader>
				</KanbanColumn>
			</Kanban>,
		)

		liftColumn(container, 'todo')

		expect(getColumn(container, 'todo')).not.toHaveAttribute('data-lifted')
	})

	it('ends the lift when the app leaves one column, which has no handle', () => {
		function Shrinking({ count }: { count: number }) {
			return (
				<Kanban
					columns={threeColumns.slice(0, count)}
					getKey={(item: Item) => item.id}
					onColumnReorder={() => {}}
					aria-label="Board"
				>
					{threeColumns.slice(0, count).map((column) => (
						<KanbanColumn key={column.id} value={column.id} aria-label={column.title}>
							<KanbanColumnHeader>
								<KanbanColumnHandle />
							</KanbanColumnHeader>
						</KanbanColumn>
					))}
				</Kanban>
			)
		}

		const { container, rerender } = renderUI(<Shrinking count={2} />)

		liftColumn(container, 'todo')

		expect(getColumn(container, 'todo')).toHaveAttribute('data-lifted')

		rerender(<Shrinking count={1} />)

		expect(getColumn(container, 'todo')).not.toHaveAttribute('data-lifted')
	})

	it('ends the lift of a card when a column lifts', () => {
		const { container } = renderUI(<FullBoard onColumnReorder={vi.fn()} />)

		liftedCard(container)

		liftColumn(container, 'done')

		expect(getCard(container, 'a')).not.toHaveAttribute('data-lifted')

		expect(getColumn(container, 'done')).toHaveAttribute('data-lifted')
	})

	it.each([
		['a board with no onColumnReorder', <FullBoard key="none" />],
		[
			'a board with one column',
			<FullBoard key="one" initial={threeColumns.slice(0, 1)} onColumnReorder={() => {}} />,
		],
	])('renders nothing on %s', (_name, ui) => {
		const { container } = renderUI(ui)

		expect(bySlot(container, 'kanban-column-handle')).toBeNull()
	})

	it('is a picture with no button on a disabled board', () => {
		const { container } = renderUI(<FullBoard onColumnReorder={vi.fn()} disabled />)

		const handle = getColumnHandle(container, 'todo')

		expect(handle).toHaveAttribute('aria-hidden', 'true')

		expect(handle).toHaveAttribute('data-disabled')

		expect(screen.queryByRole('button')).toBeNull()
	})
})
