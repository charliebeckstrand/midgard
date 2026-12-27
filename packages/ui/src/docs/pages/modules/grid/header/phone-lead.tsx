import { Avatar } from 'ui/avatar'
import { Grid } from 'ui/modules/grid'
import { person } from '../../../../data/people.ts'
import type { Person } from '../data.tsx'
import { filterableColumns, people } from '../data.tsx'

// Outside the component, so that each render gives the grid the same function.
function personAvatar({ id }: Person) {
	const { initials, color } = person(id)

	return <Avatar initials={initials} color={color} size="md" />
}

export default function PhoneLead() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			phoneColumns={['name', 'role']}
			phoneLead={personAvatar}
			columns={filterableColumns}
			rows={people}
			getKey={(row) => row.id}
		/>
	)
}
