import { Info } from 'lucide-react'
import { useHasHover } from 'ui/hooks'
import { IconButton } from 'ui/icon-button'
import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'
import type { Person } from '../data.tsx'
import { columns, people } from '../data.tsx'

/**
 * The info button after the title of the Role column. It sits in the `suffix`
 * of the column, outside the sort button. A hover opens the tooltip on a
 * device with a mouse. A press opens it on a touch screen.
 */
function RoleHint() {
	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<Tooltip trigger={trigger}>
			<TooltipTrigger>
				<IconButton size="sm" aria-label="About the role" icon={<Info />} />
			</TooltipTrigger>
			<TooltipContent>The role sets what the person can change.</TooltipContent>
		</Tooltip>
	)
}

const hintColumns: GridColumn<Person>[] = columns.map((column) =>
	column.id === 'role' ? { ...column, suffix: <RoleHint /> } : column,
)

export default function WithHint() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={hintColumns}
			rows={people.slice(0, 4)}
			getKey={(row) => row.id}
		/>
	)
}
