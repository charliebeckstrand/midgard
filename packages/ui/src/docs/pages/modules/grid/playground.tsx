import type { GridProps } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { Person } from './data.tsx'
import { columns, people } from './data.tsx'

export default function GridPlayground(props: GridProps<Person>) {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			{...props}
			columns={columns.slice(0, 3)}
			rows={people.slice(0, 3)}
			getKey={(row) => row.id}
		/>
	)
}
