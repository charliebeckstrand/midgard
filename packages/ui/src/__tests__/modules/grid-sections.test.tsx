import '../setup/grid-modules'
import { expect, it, vi } from 'vitest'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { renderUI, screen, setupUser } from '../helpers'

type Row = { id: number; name: string; city: string }

const rows: Row[] = [
	{ id: 1, name: 'Abe', city: 'Oslo' },
	{ id: 2, name: 'Bea', city: 'Oslo' },
	{ id: 3, name: 'Cal', city: 'Rome' },
]

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', value: (row) => row.name, cell: (row) => row.name },
	{ id: 'city', title: 'City', groupable: true, value: (row) => row.city, cell: () => null },
	{ id: 'id', title: 'Id', value: (row) => row.id, cell: (row) => row.id },
]

// Outside the component, so that a render keeps the keys of the rows.
const getKey = ({ id }: Row) => id

const byCity = ({ city }: Row) => city

function SectionGrid(props: Partial<GridProps<Row>>) {
	return (
		<Grid<Row>
			tableProps={{ 'aria-label': 'People' }}
			columns={columns}
			rows={rows}
			getKey={getKey}
			rowSection={byCity}
			{...props}
		/>
	)
}

/** The text of the first cell of each row of the body. */
const firstCells = () =>
	[...document.querySelectorAll('tbody tr')].map((row) => row.firstElementChild?.textContent)

/** The subtitle rows. */
const sections = () => [...document.querySelectorAll('[data-grid-section]')]

it('shows a subtitle across the columns above the rows of each section', () => {
	renderUI(<SectionGrid />)

	expect(firstCells()).toEqual(['Oslo', 'Abe', 'Bea', 'Rome', 'Cal'])

	expect(screen.getByRole('cell', { name: 'Rome' })).toHaveAttribute('colspan', '3')
})

it('keeps the roles of a subtitle in the phone layout', () => {
	renderUI(<SectionGrid phoneColumns={['name']} />)

	// The phone layout sets a CSS `display`, which takes the native roles away, so each role is in the markup.
	expect(document.querySelectorAll('[data-grid-section][role="row"] > [role="cell"]')).toHaveLength(
		2,
	)
})

it('skips a subtitle with the cursor', async () => {
	const user = setupUser()

	const onActiveCellChange = vi.fn()

	renderUI(<SectionGrid navigable onActiveCellChange={onActiveCellChange} />)

	await user.click(screen.getByText('Bea'))

	await user.keyboard('{ArrowDown}')

	expect(onActiveCellChange).toHaveBeenLastCalledWith(expect.objectContaining({ rowKey: 3 }))
})

/** The `aria-rowindex` of each row of the body. */
const rowIndexes = () =>
	[...document.querySelectorAll('tbody tr')].map((row) => row.getAttribute('aria-rowindex'))

it('counts each subtitle as a row for assistive tech', () => {
	renderUI(<SectionGrid navigable />)

	// The header, two subtitles, and three rows.
	expect(screen.getByRole('grid')).toHaveAttribute('aria-rowcount', '6')

	expect(rowIndexes()).toEqual(['2', '3', '4', '5', '6'])
})

it('counts no subtitle under pagination, because the total holds only data rows', () => {
	renderUI(<SectionGrid navigable pagination={{ defaultValue: { pageIndex: 0, pageSize: 10 } }} />)

	expect(screen.getByRole('grid')).toHaveAttribute('aria-rowcount', '4')

	expect(rowIndexes()).toEqual([null, '2', '3', null, '4'])
})

it('disables the grip of a row, because the sections hold the order', () => {
	const props = {
		columns: [{ id: 'grip', handle: true }, ...columns],
		rowReorder: { onReorder: vi.fn() },
	}

	const { rerender } = renderUI(<SectionGrid {...props} rowSection={undefined} />)

	const grip = () => screen.getAllByRole('button', { name: /Reorder/ })[0]

	expect(grip()).toBeEnabled()

	rerender(<SectionGrid {...props} />)

	expect(grip()).toBeDisabled()
})

it.each<[string, Partial<GridProps<Row>>]>([
	['while the rows are in groups', { groupBy: { value: 'city' } }],
	['with master-detail', { expandable: { render: (row) => row.name } }],
])('has no subtitles %s', (_name, props) => {
	renderUI(<SectionGrid {...props} />)

	expect(sections()).toHaveLength(0)
})

it('shows the sections of a new function above the same rows', () => {
	const { rerender } = renderUI(<SectionGrid />)

	rerender(<SectionGrid rowSection={({ name }) => name.slice(0, 1)} />)

	expect(sections().map((section) => section.textContent)).toEqual(['A', 'B', 'C'])
})
