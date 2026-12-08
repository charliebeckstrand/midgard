import type { PivotTableProps } from 'ui/pivot-table'
import { PivotTable } from 'ui/pivot-table'
import type { LoadRow } from './loads.ts'
import { loads } from './loads.ts'

export default function PivotTablePlayground(props: PivotTableProps<LoadRow>) {
	return (
		<PivotTable
			{...props}
			rows={loads}
			keys={{ row: 'lane', column: 'period', value: 'loads' }}
			rowHeader="Lane"
			aria-label="Loads by lane"
		/>
	)
}
