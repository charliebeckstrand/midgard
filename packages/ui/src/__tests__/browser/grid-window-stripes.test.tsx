import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { fireEvent, frames, getSlot, renderUI, screen, waitFor, windowBody } from '../helpers'

/**
 * The zebra stripes of a windowed grid, in a real browser. A row takes its
 * stripe from its place in the list. The rows that the body renders before it
 * do not change the stripe. Those rows are the spacer of the window, the gap
 * spacer of a kept row, the kept row itself, and an open detail panel.
 */
describe('grid window stripes (real browser)', () => {
	type Row = { id: number; name: string }

	const rows: Row[] = Array.from({ length: 300 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
	}))

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	/** Whether the cells of a row paint a wash. */
	function washed(row: Element): boolean {
		const cell = row.querySelector('td')

		return cell !== null && getComputedStyle(cell).backgroundImage !== 'none'
	}

	/** The rendered data rows of the body, each with its index in the list. */
	function dataRows(body: HTMLElement) {
		return [...body.querySelectorAll<HTMLElement>(':scope > tr[data-grid-row]')].map((row) => ({
			row,
			index: Number(row.dataset.index),
		}))
	}

	it('shades each row by the parity of its index, after a scroll past a kept row', async () => {
		const view = renderUI(
			<div style={{ width: 320 }}>
				<Grid
					navigable
					striped="odd"
					maxHeight="300px"
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
				/>
			</div>,
		)

		const scroll = getSlot(view.container, 'grid-scroll')

		const body = windowBody(view.container)

		await waitFor(() => expect(screen.queryByText('Name 2')).not.toBeNull())

		// The cursor goes to the second row, which the window keeps out of view.
		fireEvent.mouseDown(screen.getByText('Name 2').closest('td') as HTMLElement)

		await frames()

		const pitch = (screen.getByText('Name 3').closest('tr') as HTMLElement).offsetHeight

		// An odd count of rows, so the window starts at an odd index.
		scroll.scrollTop = pitch * 41

		await waitFor(() => expect(screen.queryByText('Name 30')).toBeNull())

		await frames()

		const rendered = dataRows(body)

		// The kept row of the cursor renders before the window, with its gap spacer.
		expect(rendered[0]?.index).toBe(1)

		expect(rendered.length).toBeGreaterThan(5)

		for (const { row, index } of rendered) {
			expect({ index, washed: washed(row) }).toEqual({ index, washed: index % 2 === 0 })
		}

		// The spacers get no wash.
		for (const spacer of body.querySelectorAll(':scope > tr[data-slot="grid-spacer"]')) {
			expect(washed(spacer)).toBe(false)
		}
	})

	it('does not count an open detail panel', async () => {
		const detailColumns: GridColumn<Row>[] = [{ id: 'expand', expander: true }, ...columns]

		const view = renderUI(
			<div style={{ width: 320 }}>
				<Grid
					striped="odd"
					maxHeight="300px"
					columns={detailColumns}
					rows={rows}
					getKey={(row) => row.id}
					expandable={{
						defaultValue: new Set([2]),
						render: (row) => <div style={{ height: 50 }}>Detail {row.name}</div>,
					}}
				/>
			</div>,
		)

		const body = windowBody(view.container)

		await waitFor(() => expect(screen.queryByText('Detail Name 2')).not.toBeNull())

		const panel = screen.getByText('Detail Name 2').closest('tr') as HTMLElement

		expect(washed(panel)).toBe(false)

		// The rows alternate across the panel: the rows of index 0 and 2 are shaded.
		const shades = [...body.querySelectorAll<HTMLElement>(':scope > tr[data-grid-row]')]
			.slice(0, 4)
			.map(washed)

		expect(shades).toEqual([true, false, true, false])
	})

	it('counts a group header as a row, and shades it by its place', async () => {
		type Member = { id: number; name: string; team: string }

		const members: Member[] = Array.from({ length: 300 }, (_, index) => ({
			id: index + 1,
			name: `Member ${index + 1}`,
			team: `Team ${Math.floor(index / 2)}`,
		}))

		const view = renderUI(
			<div style={{ width: 320 }}>
				<Grid<Member>
					striped="odd"
					maxHeight="300px"
					columns={[
						{ id: 'name', title: 'Name', cell: (row) => row.name },
						{ id: 'team', title: 'Team', cell: (row) => row.team },
					]}
					rows={members}
					getKey={(row) => row.id}
					groupBy={{ value: 'team' }}
				/>
			</div>,
		)

		const body = windowBody(view.container)

		await waitFor(() => expect(screen.queryByText('Member 2')).not.toBeNull())

		// Each group is a header and its two rows. The stripe counts both kinds,
		// so the header of each group alternates with the header before it.
		const shades = [...body.querySelectorAll<HTMLElement>(':scope > tr[data-index]')]
			.slice(0, 8)
			.map(washed)

		expect(shades).toEqual([true, false, true, false, true, false, true, false])
	})

	it.each([
		['odd', 'Name 1'],
		['even', 'Name 2'],
	] as const)('adds the hover to the stripe of a hovered %s row', async (striped, name) => {
		renderUI(
			<div style={{ width: 320 }}>
				<Grid
					hover
					striped={striped}
					maxHeight="300px"
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
				/>
			</div>,
		)

		await waitFor(() => expect(screen.queryByText(name)).not.toBeNull())

		const row = screen.getByText(name).closest('tr') as HTMLElement

		expect(row.dataset.stripe).toBe(striped)

		await userEvent.hover(row)

		await waitFor(() =>
			expect(getComputedStyle(row).getPropertyValue('--row-wash')).toContain('7.5%'),
		)
	})
})
