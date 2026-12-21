import '../setup/grid-modules'
import { describe, expect } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import {
	describeColumnVisibility,
	describeCommit,
	describeResize,
	describeSettle,
} from '../../modules/grid/engine/grid-announcements'
import { GRID_STATUS_DEBOUNCE_MS } from '../../modules/grid/engine/grid-constants'
import { intlEn } from '../../primitives/intl/intl-catalog'
import {
	FIRST_WRITE_MS,
	expectAnnouncement,
	fireEvent,
	flushAnnouncer,
	liveRegion,
	renderUI,
	screen,
	setupUser,
} from '../helpers'
import { it } from '../helpers/fake-clock'

/**
 * Grid status messages (WCAG 4.1.3): sort, selection, and page changes narrate
 * to the shared polite live region without moving focus. The region is created
 * lazily on first announce and reset between tests (see `setup/index.ts`), so an
 * empty region right after mount proves the change (not the initial value) spoke.
 */
describe('Grid announcements', () => {
	type Row = { name: string; age: number }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, sortable: true },
		{ id: 'age', title: 'Age', cell: (row) => row.age, sortable: true },
	]

	const rows: Row[] = [
		{ name: 'Alice', age: 30 },
		{ name: 'Bob', age: 25 },
	]

	const getKey = (row: Row) => row.name

	it('announces the sort politely on change, skipping mount', async () => {
		const user = setupUser()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		// Lazily created on first announce; absent/empty means mount stayed silent.
		expect(liveRegion()?.textContent ?? '').toBe('')

		await user.click(screen.getByRole('button', { name: 'Sort by Name' }))

		await expectAnnouncement('Sorted by Name ascending')
	})

	it('announces the selection count when a selectable grid changes', async () => {
		const user = setupUser()

		const selectColumns: GridColumn<Row>[] = [{ id: 'select', selectable: true }, ...columns]

		renderUI(<Grid columns={selectColumns} rows={rows} getKey={getKey} />)

		await user.click(screen.getByRole('checkbox', { name: 'Select all rows' }))

		await expectAnnouncement('All rows selected')
	})

	it('scopes the select-all announcement to the page when paginated', async () => {
		const user = setupUser()

		const selectColumns: GridColumn<Row>[] = [{ id: 'select', selectable: true }, ...columns]

		const many: Row[] = Array.from({ length: 12 }, (_, i) => ({ name: `Name ${i + 1}`, age: i }))

		renderUI(
			<Grid
				columns={selectColumns}
				rows={many}
				getKey={(row) => row.name}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
			/>,
		)

		// Select-all is page-scoped under pagination, so the announcement says so
		// rather than overclaiming every row across all pages.
		await user.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }))

		await expectAnnouncement('All rows on this page selected')
	})

	it('stays silent when a page turn or a search changes the rows and not the selection', async ({
		clock,
	}) => {
		const selectColumns: GridColumn<Row>[] = [
			{ id: 'select', selectable: true },
			{ ...(columns[0] as GridColumn<Row>), value: (row) => row.name },
		]

		const many: Row[] = Array.from({ length: 12 }, (_, i) => ({ name: `Name ${i + 1}`, age: i }))

		// A new set for each render, as a consumer that derives it gives.
		const grid = (query: string) => (
			<Grid
				columns={selectColumns}
				rows={many}
				getKey={(row) => row.name}
				selection={{ value: new Set(['Name 1', 'Name 2', 'Name 3', 'Name 4', 'Name 5']) }}
				search={{ value: query }}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
			/>
		)

		const view = renderUI(grid(''))

		await clock.user.click(screen.getByRole('button', { name: 'Next page' }))

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()?.textContent ?? '').toBe('')

		view.rerender(grid('Name 4'))

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()?.textContent ?? '').toBe('')
	})

	it('announces a select-all on a second page, whose message is the same', async ({ clock }) => {
		const many: Row[] = Array.from({ length: 12 }, (_, i) => ({ name: `Name ${i + 1}`, age: i }))

		renderUI(
			<Grid
				columns={[{ id: 'select', selectable: true }, ...columns]}
				rows={many}
				getKey={(row) => row.name}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
			/>,
		)

		const selectAll = () =>
			clock.user.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }))

		await selectAll()

		await clock.advance(FIRST_WRITE_MS)

		const first = liveRegion()?.textContent

		expect(first).toBe('All rows on this page selected')

		await clock.user.click(screen.getByRole('button', { name: 'Next page' }))

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()?.textContent).toBe(first)

		await selectAll()

		await clock.advance(FIRST_WRITE_MS)

		// The announcer adds a no-break space to a repeat, so the region changes.
		expect(liveRegion()?.textContent).toBe(`${first}\u00A0`)
	})

	it('stays silent on selection changes when no column is selectable', async () => {
		const user = setupUser()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} onRowClick={() => {}} />)

		await user.click(screen.getByText('Alice'))

		// Wait past the first write of a new region, so that the check below can fail.
		await flushAnnouncer()

		// No selection column, so a row interaction never narrates a selection count.
		expect(liveRegion()?.textContent ?? '').toBe('')
	})

	it('exposes the paginated range as a polite live region that tracks navigation', async () => {
		const user = setupUser()

		const many: Row[] = Array.from({ length: 12 }, (_, i) => ({ name: `Name ${i + 1}`, age: i }))

		renderUI(
			<Grid
				columns={columns}
				rows={many}
				getKey={(row) => row.name}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
			/>,
		)

		// The on-screen status itself is the live region (role="status"), so the new
		// range is announced on navigation without duplicating the text off-screen.
		const status = screen.getByText(/1.5 of 12/)

		expect(status).toHaveRole('status')

		await user.click(screen.getByRole('button', { name: 'Next page' }))

		expect(status).toHaveTextContent(/6.10 of 12/)
	})

	it('announces an unpin from the pinned column button', async () => {
		const user = setupUser()

		const pinnedColumns: GridColumn<Row>[] = [
			{ ...columns[0], pinned: 'left' } as GridColumn<Row>,
			columns[1] as GridColumn<Row>,
		]

		renderUI(<Grid columns={pinnedColumns} rows={rows} getKey={getKey} />)

		await user.click(screen.getByRole('button', { name: 'Unpin Name' }))

		await expectAnnouncement('Unpinned Name')
	})

	it('keeps the label of a sorted column that it hides', async () => {
		const user = setupUser()

		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnManager={{ toolbar: true }} />,
		)

		await user.click(screen.getByRole('button', { name: 'Sort by Name' }))

		await user.click(screen.getByRole('button', { name: 'Manage columns' }))

		await user.click(screen.getByRole('checkbox', { name: 'Show Name' }))

		// The sort survives the hide. Its announcement keeps the label, so it does
		// not change, and it does not speak the raw column id.
		await expectAnnouncement('Hid Name column')

		expect(liveRegion()).not.toHaveTextContent(/Sorted by name/)
	})

	it('announces a settled column resize after a keyboard nudge', async ({ clock }) => {
		renderUI(<Grid resizable columns={columns} rows={rows} getKey={getKey} />)

		const separator = screen.getByRole('separator', { name: 'Resize Name' })

		separator.focus()

		fireEvent.keyDown(separator, { key: 'ArrowRight' })

		// Debounced: a run of nudges settles into one "Name column N pixels" message
		// once the settle window elapses.
		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()?.textContent ?? '').toMatch(/Name column \d+ pixels/)
	})
})

/**
 * Pure announcement builders (WCAG 4.1.3): unit-tested without rendering so the
 * exact wording the live region speaks is pinned.
 */
describe('Grid announcement builders', () => {
	it('describes a show and a hide', () => {
		expect(describeColumnVisibility(intlEn, 'Age', true)).toBe('Hid Age column')

		expect(describeColumnVisibility(intlEn, 'Age', false)).toBe('Showed Age column')
	})

	it('describes a settled resize, rounding the width', () => {
		expect(describeResize(intlEn, 'Name', 240.6)).toBe('Name column 241 pixels')
	})

	it('describes a commit by its column and its row', () => {
		expect(describeCommit(intlEn, ['Name'], 'Alice')).toBe('Name updated for Alice')

		expect(describeCommit(intlEn, ['Name', 'Age'], 'Alice')).toBe('2 cells updated for Alice')

		// Cells across rows name no row.
		expect(describeCommit(intlEn, ['Name', 'Name', 'Age'])).toBe('3 cells updated')
	})

	it('describes a settled batch, accepted, refused, or both', () => {
		expect(describeSettle(intlEn, ['Name'], [], 'row 1')).toBe('Name updated for row 1')

		expect(describeSettle(intlEn, [], ['Name', 'Age'], 'row 1')).toBe('2 cells not saved for row 1')

		expect(describeSettle(intlEn, ['Age'], ['Name'], 'row 1')).toBe(
			'Age updated, Name not saved for row 1',
		)
	})
})
