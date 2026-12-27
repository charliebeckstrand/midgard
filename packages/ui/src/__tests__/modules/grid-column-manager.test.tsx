import { Profiler, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { GridColumnManager } from '../../modules/grid/grid-column-manager'
import { GridManagerDialog } from '../../modules/grid/grid-manager-dialog'
import type { GridColumnManagerItem } from '../../modules/grid/types'
import {
	allBySlot,
	bySlot,
	fireEvent,
	getSlot,
	renderUI,
	screen,
	setupUser,
	within,
} from '../helpers'

const columns: GridColumnManagerItem[] = [
	{ id: 'name', title: 'Name', pinned: 'left' },
	{ id: 'email', title: 'Email' },
	{ id: 'role', title: 'Role' },
]

/** The text of each non-empty label, in document order. */
const labels = () =>
	Array.from(document.querySelectorAll('label'))
		.map((label) => label.textContent)
		.filter((text): text is string => !!text && text.length > 0)

/** Focuses `item`, lifts it with Space, and moves it down one place with ArrowDown. */
const moveDown = (item: HTMLElement) => {
	item.focus()

	fireEvent.keyDown(item, { key: ' ' })

	fireEvent.keyDown(item, { key: 'ArrowDown' })
}

describe('GridColumnManager', () => {
	it('renders one item per column', () => {
		const { container } = renderUI(<GridColumnManager columns={columns} />)

		expect(allBySlot(container, 'list-item')).toHaveLength(3)
	})

	// One checkbox is not a group, and the rows are already in a list.
	it('wraps no row in an unnamed group', () => {
		const { container } = renderUI(<GridColumnManager columns={columns} />)

		expect(container.querySelectorAll('[role="group"]')).toHaveLength(0)

		expect(screen.getAllByRole('checkbox')).toHaveLength(3)
	})

	it('toggles a column visibility when its checkbox is clicked', async () => {
		const onHiddenChange = vi.fn()

		renderUI(<GridColumnManager columns={columns} onHiddenChange={onHiddenChange} />)

		const user = setupUser()

		await user.click(screen.getByRole('checkbox', { name: 'Show Email' }))

		expect(onHiddenChange).toHaveBeenCalledWith(new Set(['email']))
	})

	it('lists every orderable column when the stored order is empty', () => {
		// An empty persisted order (nothing saved yet, or a stale preference) must
		// not blank the orderable section: absent ids append in declaration order,
		// the engine's own contract.
		const { container } = renderUI(<GridColumnManager columns={columns} order={[]} />)

		expect(allBySlot(container, 'list-item')).toHaveLength(3)

		expect(screen.getByRole('checkbox', { name: 'Show Email' })).toBeInTheDocument()

		expect(screen.getByRole('checkbox', { name: 'Show Role' })).toBeInTheDocument()
	})

	it('appends columns missing from a stale stored order, in declaration order', () => {
		// A saved order that predates a newly added column still shows the new one.
		const { container } = renderUI(<GridColumnManager columns={columns} order={['role']} />)

		expect(allBySlot(container, 'list-item')).toHaveLength(3)

		const texts = Array.from(container.querySelectorAll('[data-slot="list-item"]')).map((item) =>
			item.textContent?.trim(),
		)

		// Pinned Name leads its group; Role (in the order) precedes Email (appended).
		expect(texts.indexOf('Role')).toBeLessThan(texts.indexOf('Email'))
	})

	it('follows a stored order and a hidden set that hold a number id as text, and lists each column one time', () => {
		renderUI(
			<GridColumnManager
				columns={[
					{ id: 1, title: 'One' },
					{ id: 2, title: 'Two' },
					{ id: 3, title: 'Three' },
				]}
				order={['3', '1', '2', 1, 2, 3]}
				hidden={new Set(['1'])}
			/>,
		)

		expect(labels()).toEqual(['Three', 'One', 'Two'])

		expect(screen.getByRole('checkbox', { name: 'Show One' })).toBeUnchecked()
	})

	it('keeps each column when it reorders under a partial stored order', () => {
		const onOrderChange = vi.fn()

		const { container } = renderUI(
			<GridColumnManager columns={columns} order={['role']} onOrderChange={onOrderChange} />,
		)

		// Items render [name, role, email]: Role from the order, Email appended.
		const role = allBySlot(container, 'list-item')[1] as HTMLElement

		moveDown(role)

		// The committed order names every column, so the move does not drop one.
		expect(onOrderChange).toHaveBeenCalledWith(['email', 'name', 'role'])
	})

	it('reorders an orderable column via the keyboard, keeping pinned columns first', () => {
		const onOrderChange = vi.fn()

		const { container } = renderUI(
			<GridColumnManager columns={columns} onOrderChange={onOrderChange} />,
		)

		// Items render pinned-list first, then the orderable list: [name, email, role].
		const email = allBySlot(container, 'list-item')[1] as HTMLElement

		// Space lifts, ArrowDown moves the lifted item down and commits the reorder.
		moveDown(email)

		expect(onOrderChange).toHaveBeenCalledWith(['name', 'role', 'email'])
	})

	it('renders drag handles for the orderable columns by default', () => {
		const { container } = renderUI(<GridColumnManager columns={columns} />)

		// The two scrolling columns (email, role) carry drag grips; the pinned
		// column lists in its own non-sortable group without one.
		expect(allBySlot(container, 'list-handle')).toHaveLength(2)
	})

	it('renders no drag handles when reorderable is false', () => {
		const { container } = renderUI(<GridColumnManager columns={columns} reorderable={false} />)

		expect(allBySlot(container, 'list-handle')).toHaveLength(0)
	})

	it('does not reorder via the keyboard when reorderable is false', () => {
		const onOrderChange = vi.fn()

		const { container } = renderUI(
			<GridColumnManager columns={columns} reorderable={false} onOrderChange={onOrderChange} />,
		)

		const email = allBySlot(container, 'list-item')[1] as HTMLElement

		moveDown(email)

		expect(onOrderChange).not.toHaveBeenCalled()
	})

	// The group editor takes the place of the flat list when the groups are
	// bound. Without reorder, a column changes its group only through the
	// "Move to" menu, and a group keeps its place.
	it('renders no drag handles in the group editor when reorderable is false', () => {
		const groups = [{ id: 'contact', title: 'Contact', columns: ['email'] }]

		const view = (reorderable: boolean) => (
			<GridColumnManager
				columns={columns}
				reorderable={reorderable}
				groups={groups}
				onGroupsChange={vi.fn()}
			/>
		)

		const { rerender } = renderUI(view(true))

		expect(screen.getByRole('button', { name: 'Move Email' })).toHaveAttribute(
			'aria-roledescription',
		)

		expect(screen.getByRole('button', { name: 'Move group Contact' })).toBeInTheDocument()

		rerender(view(false))

		expect(screen.queryByRole('button', { name: 'Move group Contact' })).not.toBeInTheDocument()

		// The column keeps a menu button for "Move to", and it is not a grip.
		expect(screen.getByRole('button', { name: 'Move Email' })).not.toHaveAttribute(
			'aria-roledescription',
		)
	})

	it('still toggles visibility when reorderable is false', async () => {
		const onHiddenChange = vi.fn()

		renderUI(
			<GridColumnManager columns={columns} reorderable={false} onHiddenChange={onHiddenChange} />,
		)

		const user = setupUser()

		await user.click(screen.getByRole('checkbox', { name: 'Show Email' }))

		expect(onHiddenChange).toHaveBeenCalledWith(new Set(['email']))
	})

	it('preserves ids outside the manager set (select/actions) in place on reorder', () => {
		const onOrderChange = vi.fn()

		// The Grid's full order includes the selection and actions columns,
		// which are filtered out of the manager's `columns`; they must survive
		// a reorder in their original positions rather than being dropped.
		const { container } = renderUI(
			<GridColumnManager
				columns={columns}
				order={['select', 'name', 'email', 'role', 'actions']}
				onOrderChange={onOrderChange}
			/>,
		)

		const email = allBySlot(container, 'list-item')[1] as HTMLElement

		moveDown(email)

		expect(onOrderChange).toHaveBeenCalledWith(['select', 'name', 'role', 'email', 'actions'])
	})

	it('renders a save-preset button only when onSavePreset is provided', () => {
		const { rerender } = renderUI(<GridColumnManager columns={columns} />)

		expect(screen.queryByRole('button', { name: 'Save as preset' })).not.toBeInTheDocument()

		rerender(<GridColumnManager columns={columns} onSavePreset={() => {}} />)

		expect(screen.getByRole('button', { name: 'Save as preset' })).toBeInTheDocument()
	})

	it('invokes onSavePreset with the current order and hidden columns', async () => {
		const onSavePreset = vi.fn()

		renderUI(
			<GridColumnManager
				columns={columns}
				hidden={new Set(['role'])}
				onSavePreset={onSavePreset}
			/>,
		)

		const user = setupUser()

		await user.click(screen.getByRole('button', { name: 'Save as preset' }))

		expect(onSavePreset).toHaveBeenCalledWith({
			order: ['name', 'email', 'role'],
			hidden: ['role'],
		})
	})

	it('renders pinned and orderable columns in separate groups', () => {
		const { container } = renderUI(<GridColumnManager columns={columns} />)

		const lists = container.querySelectorAll('ul, ol')

		// Two lists rendered: one for pinned, one for orderable columns.
		expect(lists).toHaveLength(2)
	})

	// One scrolling column has no other place to take, so its row shows no grip.
	it('holds the place of the grip beside a pinned row, and only there', () => {
		const lead = (label: string) =>
			screen.getByRole('checkbox', { name: label }).closest('li')?.querySelector('svg.invisible')

		const { rerender } = renderUI(<GridColumnManager columns={columns.slice(0, 2)} />)

		expect(lead('Show Email')).toBeInTheDocument()

		rerender(<GridColumnManager columns={columns.slice(1, 2)} />)

		expect(lead('Show Email')).toBeNull()
	})

	it('does not render the pinned section when no columns are pinned', () => {
		const { container } = renderUI(
			<GridColumnManager
				columns={[
					{ id: 'email', title: 'Email' },
					{ id: 'role', title: 'Role' },
				]}
			/>,
		)

		const lists = container.querySelectorAll('ul, ol')

		expect(lists.length).toBe(1)
	})

	it('marks a hideable=false checkbox as disabled', () => {
		renderUI(
			<GridColumnManager
				columns={[
					{ id: 'name', title: 'Name', pinned: 'left' },
					{ id: 'email', title: 'Email', hideable: false },
				]}
			/>,
		)

		const checkbox = screen.getByRole('checkbox', { name: 'Show Email' })

		expect(checkbox).toBeDisabled()
	})

	it('checks a hideable=false checkbox when the hidden set names its column', () => {
		renderUI(
			<GridColumnManager
				columns={[
					{ id: 'email', title: 'Email', hideable: false },
					{ id: 'role', title: 'Role' },
				]}
				hidden={new Set(['email', 'role'])}
			/>,
		)

		// The flag wins over the hidden set: the column shows, so its row is checked.
		const checkbox = screen.getByRole('checkbox', { name: 'Show Email' })

		expect(checkbox).toBeChecked()

		expect(checkbox).toBeDisabled()

		expect(screen.getByRole('checkbox', { name: 'Show Role' })).toBeUnchecked()
	})

	it('uses controlled order when provided', () => {
		const onOrderChange = vi.fn()

		renderUI(
			<GridColumnManager
				columns={columns}
				order={['name', 'role', 'email']}
				onOrderChange={onOrderChange}
			/>,
		)

		// Pinned column "name" stays at the top; orderable list follows controlled order.
		expect(labels()).toEqual(['Name', 'Role', 'Email'])
	})

	it('falls back to a generated label when a pinned column title is non-string', () => {
		renderUI(
			<GridColumnManager columns={[{ id: 'name', title: <span>Name</span>, pinned: 'left' }]} />,
		)

		// The aria-label falls back to the id when title is non-string.
		expect(screen.getByRole('checkbox', { name: /name \(pinned\)/i })).toBeInTheDocument()
	})

	it('toggles back to visible when the same checkbox is clicked twice', async () => {
		const onHiddenChange = vi.fn()

		renderUI(
			<GridColumnManager
				columns={columns}
				hidden={new Set(['email'])}
				onHiddenChange={onHiddenChange}
			/>,
		)

		const user = setupUser()

		await user.click(screen.getByRole('checkbox', { name: 'Show Email' }))

		expect(onHiddenChange).toHaveBeenLastCalledWith(new Set())
	})
})

describe('GridColumnManager pinning', () => {
	it('renders left-pinned columns prepended and right-pinned appended', () => {
		const cols: GridColumnManagerItem[] = [
			{ id: 'a', title: 'A' },
			{ id: 'b', title: 'B', pinned: 'left' },
			{ id: 'c', title: 'C', pinned: 'right' },
			{ id: 'd', title: 'D' },
		]

		renderUI(<GridColumnManager columns={cols} />)

		// Left group prepended, the scrolling columns in the middle, right appended.
		expect(labels()).toEqual(['B', 'A', 'D', 'C'])
	})

	it.each([
		['Email', 'left', 'email'],
		['Role', 'right', 'role'],
	] as const)(
		'pins the scrolling %s column to the %s edge through its pin control',
		(title, side, id) => {
			const onPinChange = vi.fn()

			renderUI(<GridColumnManager columns={columns} onPinChange={onPinChange} />)

			fireEvent.click(screen.getByRole('button', { name: `Pin ${title}` }))

			fireEvent.click(screen.getByRole('menuitem', { name: `Pin ${side}` }))

			expect(onPinChange).toHaveBeenCalledWith(id, side)
		},
	)

	it('offers the opposite edge and Unpin on a pinned column, and unpins on select', () => {
		const onPinChange = vi.fn()

		renderUI(<GridColumnManager columns={columns} onPinChange={onPinChange} />)

		// Name is pinned left: its control offers Pin right and Unpin, not Pin left.
		fireEvent.click(screen.getByRole('button', { name: 'Pin Name' }))

		expect(screen.getByRole('menuitem', { name: 'Pin right' })).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Pin left' })).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Unpin' }))

		expect(onPinChange).toHaveBeenCalledWith('name', false)
	})

	it('shows a locked column with a static lock and no pin control', () => {
		const onPinChange = vi.fn()

		const cols: GridColumnManagerItem[] = [
			{ id: 'id', title: 'ID', locked: 'left' },
			{ id: 'email', title: 'Email' },
		]

		renderUI(<GridColumnManager columns={cols} onPinChange={onPinChange} />)

		// The locked column exposes no interactive pin control...
		expect(screen.queryByRole('button', { name: 'Pin ID' })).not.toBeInTheDocument()

		// ...its checkbox is disabled and marked locked...
		expect(screen.getByRole('checkbox', { name: 'ID (locked)' })).toBeDisabled()

		// ...while the scrolling column still gets one.
		expect(screen.getByRole('button', { name: 'Pin Email' })).toBeInTheDocument()
	})

	it('marks a locked column on either edge with a lock', () => {
		const cols: GridColumnManagerItem[] = [
			{ id: 'name', title: 'Name', locked: 'left' },
			{ id: 'email', title: 'Email' },
			{ id: 'actions', title: 'Actions', locked: 'right' },
		]

		const { container } = renderUI(<GridColumnManager columns={cols} onPinChange={() => {}} />)

		// Both locked rows lead with a lock, not the edge arrows of the pin menu.
		expect(container.querySelectorAll('.lucide-lock')).toHaveLength(2)

		expect(container.querySelector('.lucide-arrow-left-to-line')).toBeNull()

		expect(container.querySelector('.lucide-arrow-right-to-line')).toBeNull()
	})

	it('appends a right-locked column to the list', () => {
		const cols: GridColumnManagerItem[] = [
			{ id: 'a', title: 'A' },
			{ id: 'actions', title: 'Actions', locked: 'right' },
		]

		renderUI(<GridColumnManager columns={cols} />)

		expect(labels()).toEqual(['A', 'Actions'])
	})

	it('pins a scrolling column from the group editor', () => {
		const onPinChange = vi.fn()

		renderUI(
			<GridColumnManager
				columns={columns}
				groups={[{ id: 'contact', title: 'Contact', columns: ['email'] }]}
				onGroupsChange={vi.fn()}
				onPinChange={onPinChange}
			/>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Pin Email' }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Pin right' }))

		expect(onPinChange).toHaveBeenCalledWith('email', 'right')
	})

	it('omits pin controls entirely when no onPinChange handler is given', () => {
		renderUI(<GridColumnManager columns={columns} />)

		// The pinned column still lists (disabled checkbox) but offers no pin button.
		expect(screen.getByRole('checkbox', { name: /Name \(pinned\)/ })).toBeDisabled()

		expect(screen.queryByRole('button', { name: 'Pin Name' })).not.toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Pin Email' })).not.toBeInTheDocument()
	})
})

describe('GridColumnManager filtering', () => {
	// Four orderable columns, two of them ('Beta', 'Delta') matching 'ta': enough
	// to reorder one match past another with non-matching columns on both sides.
	const greek: GridColumnManagerItem[] = [
		{ id: 'alpha', title: 'Alpha' },
		{ id: 'beta', title: 'Beta' },
		{ id: 'gamma', title: 'Gamma' },
		{ id: 'delta', title: 'Delta' },
	]

	const field = () => screen.getByRole('searchbox', { name: 'Filter columns' })

	it('heads the manager with a filter field by default', () => {
		const { container } = renderUI(<GridColumnManager columns={columns} />)

		expect(container.querySelector('[data-slot="search-input"]')).not.toBeNull()
	})

	it('drops the filter field when filterable is false', () => {
		const { container } = renderUI(<GridColumnManager columns={columns} filterable={false} />)

		expect(container.querySelector('[data-slot="search-input"]')).toBeNull()

		expect(allBySlot(container, 'list-item')).toHaveLength(3)
	})

	it('narrows every group to the columns matching the query', async () => {
		const user = setupUser()

		const { container } = renderUI(<GridColumnManager columns={columns} />)

		await user.type(field(), 'ema')

		expect(allBySlot(container, 'list-item')).toHaveLength(1)

		expect(screen.getByRole('checkbox', { name: 'Show Email' })).toBeInTheDocument()

		// The pinned group goes with its only column, rather than standing empty.
		expect(screen.queryByRole('checkbox', { name: /Name \(pinned\)/ })).not.toBeInTheDocument()
	})

	it('matches column labels case-insensitively', async () => {
		const user = setupUser()

		renderUI(<GridColumnManager columns={columns} />)

		await user.type(field(), 'ROLE')

		expect(screen.getByRole('checkbox', { name: 'Show Role' })).toBeInTheDocument()

		expect(screen.queryByRole('checkbox', { name: 'Show Email' })).not.toBeInTheDocument()
	})

	it('matches column labels with accents ignored on either side', async () => {
		const user = setupUser()

		const accented: GridColumnManagerItem[] = [
			{ id: 'cafe', title: 'Café' },
			{ id: 'city', title: 'City' },
			{ id: 'resume', title: 'Resume' },
		]

		renderUI(<GridColumnManager columns={accented} />)

		await user.type(field(), 'Cafe')

		expect(screen.getByRole('checkbox', { name: 'Show Café' })).toBeInTheDocument()

		expect(screen.queryByRole('checkbox', { name: 'Show City' })).not.toBeInTheDocument()

		await user.clear(field())

		await user.type(field(), 'résumé')

		expect(screen.getByRole('checkbox', { name: 'Show Resume' })).toBeInTheDocument()

		expect(screen.queryByRole('checkbox', { name: 'Show Café' })).not.toBeInTheDocument()
	})

	it('stands one no-results status in for the lists when nothing matches', async () => {
		const user = setupUser()

		renderUI(<GridColumnManager columns={columns} />)

		await user.type(field(), 'zzz')

		expect(screen.getByText('No results')).toBeInTheDocument()

		expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
	})

	it('lists a matching frozen row alone, with no status, when no scrolling row matches', async () => {
		const user = setupUser()

		const { container } = renderUI(<GridColumnManager columns={columns} />)

		// 'nam' matches the left-pinned Name and nothing that scrolls. A row matches,
		// so the editor shows no no-results status.
		await user.type(field(), 'nam')

		expect(screen.getByRole('checkbox', { name: /Name \(pinned\)/ })).toBeInTheDocument()

		expect(screen.queryByText('No results')).not.toBeInTheDocument()

		expect(screen.queryByRole('status')).not.toBeInTheDocument()

		expect(allBySlot(container, 'list-item')).toHaveLength(1)
	})

	it('holds every filtered-out column in its slot when a match is reordered', async () => {
		const onOrderChange = vi.fn()

		const user = setupUser()

		const { container } = renderUI(
			<GridColumnManager columns={greek} onOrderChange={onOrderChange} />,
		)

		await user.type(field(), 'ta')

		const items = allBySlot(container, 'list-item')

		expect(items).toHaveLength(2)

		const beta = items[0] as HTMLElement

		// Space lifts, ArrowDown drops Beta past Delta: the only other row on
		// screen. Alpha and Gamma never moved, so they keep their own slots and only
		// the two matching ones swap.
		moveDown(beta)

		expect(onOrderChange).toHaveBeenCalledWith(['alpha', 'delta', 'gamma', 'beta'])
	})

	it('still toggles visibility while a query is active', async () => {
		const onHiddenChange = vi.fn()

		const user = setupUser()

		renderUI(<GridColumnManager columns={columns} onHiddenChange={onHiddenChange} />)

		await user.type(field(), 'ema')

		await user.click(screen.getByRole('checkbox', { name: 'Show Email' }))

		expect(onHiddenChange).toHaveBeenCalledWith(new Set(['email']))
	})

	it('restores every column when the query is cleared', async () => {
		const user = setupUser()

		const { container } = renderUI(<GridColumnManager columns={columns} />)

		await user.type(field(), 'ema')

		expect(allBySlot(container, 'list-item')).toHaveLength(1)

		await user.click(screen.getByRole('button', { name: 'Clear search' }))

		expect(allBySlot(container, 'list-item')).toHaveLength(3)
	})

	// A deferred query lags the field by one commit. The `Profiler` reads the DOM
	// at each commit, so it sees a commit that shows the empty field over the
	// narrowed list.
	it('restores every column in the same commit that clears the field', async () => {
		const user = setupUser()

		const stale: number[] = []

		const { container } = renderUI(
			<Profiler
				id="manager"
				onRender={() => {
					const rows = allBySlot(document.body, 'list-item').length

					if ((field() as HTMLInputElement).value === '' && rows !== 3) stale.push(rows)
				}}
			>
				<GridColumnManager columns={columns} />
			</Profiler>,
		)

		await user.type(field(), 'ema')

		await user.click(screen.getByRole('button', { name: 'Clear search' }))

		expect(stale).toEqual([])

		expect(allBySlot(container, 'list-item')).toHaveLength(3)
	})
})

describe('GridManagerDialog', () => {
	// The dialog is purely controlled; its trigger lives in `GridToolbar` (covered
	// through `<Grid>`). The harness drives `open` itself to exercise the dialog.
	function Harness() {
		const [open, setOpen] = useState(false)

		return (
			<>
				<button type="button" onClick={() => setOpen(true)}>
					Open
				</button>

				<GridManagerDialog open={open} onOpenChange={setOpen} label="Manage columns">
					<GridColumnManager
						columns={columns}
						order={['name', 'email', 'role']}
						onOrderChange={() => {}}
						hidden={new Set()}
						onHiddenChange={() => {}}
						onPinChange={() => {}}
					/>
				</GridManagerDialog>
			</>
		)
	}

	it('shows the manager while open and closes via the X in its header', async () => {
		const user = setupUser()

		renderUI(<Harness />)

		expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Open' }))

		const dialog = screen.getByRole('dialog', { name: 'Manage columns' })

		expect(bySlot(dialog, 'dialog-footer')).toBeNull()

		await user.click(
			within(getSlot(dialog, 'dialog-header')).getByRole('button', { name: 'Close' }),
		)

		expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
	})
})
