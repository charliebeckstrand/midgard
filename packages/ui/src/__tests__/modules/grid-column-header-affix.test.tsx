import '../setup/grid-modules'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { renderUI, screen } from '../helpers'

// The `prefix` and the `suffix` of a column go before and after the title,
// outside the sort button. A button in the sort button is not valid HTML.
// Neither is part of the name of the header.

type Row = { id: number; api: boolean }

const rows: Row[] = [{ id: 1, api: true }]

const getKey = (row: Row) => row.id

const suffix = <button type="button">About API Supported</button>

function renderColumn(column: Partial<GridColumn<Row>>): void {
	renderUI(
		<Grid
			columns={[
				{ id: 'api', title: 'API Supported', suffix, cell: (row) => String(row.api), ...column },
			]}
			rows={rows}
			getKey={getKey}
		/>,
	)
}

describe('the suffix of a column', () => {
	it('renders outside the sort button, in the header', () => {
		renderColumn({ sortable: true })

		const sort = screen.getByRole('button', { name: 'Sort by API Supported' })

		const about = screen.getByRole('button', { name: 'About API Supported' })

		expect(sort).not.toContainElement(about)

		expect(screen.getByRole('columnheader')).toContainElement(about)
	})

	it('is not part of the name of the header', () => {
		renderColumn({ sortable: true })

		expect(screen.getByRole('columnheader')).toHaveAccessibleName('API Supported')
	})

	it('renders in a column that does not sort', () => {
		renderColumn({ sortable: false })

		expect(screen.queryByRole('button', { name: /^Sort by/ })).toBeNull()

		expect(screen.getByRole('button', { name: 'About API Supported' })).toBeInTheDocument()
	})

	it('renders the prefix before the title, outside the sort button', () => {
		renderColumn({ sortable: true, prefix: <button type="button">Status</button> })

		const sort = screen.getByRole('button', { name: 'Sort by API Supported' })

		const status = screen.getByRole('button', { name: 'Status' })

		expect(sort).not.toContainElement(status)

		expect(status.compareDocumentPosition(sort) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

		expect(screen.getByRole('columnheader')).toHaveAccessibleName('API Supported')
	})
})
