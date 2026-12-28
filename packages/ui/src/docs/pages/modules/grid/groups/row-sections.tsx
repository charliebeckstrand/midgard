import { Grid } from 'ui/modules/grid'
import { personStatuses } from '../../../../data/people.ts'
import type { Person } from '../data.tsx'
import { columns, people } from '../data.tsx'

// The rows come sorted by the value that gives the section.
const rows = people.toSorted((one, other) => one.status.localeCompare(other.status))

// Outside the component, so that each render gives the grid the same function.
const personStatus = ({ status }: Person) => personStatuses[status]

export default function RowSections() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			phoneColumns={['name', 'role']}
			columns={columns}
			rows={rows}
			getKey={(row) => row.id}
			rowSection={personStatus}
		/>
	)
}
