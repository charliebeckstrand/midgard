import { PivotTable } from 'ui/pivot-table'
import { loads } from './loads.ts'

export default function PivotTablePlayground() {
	return (
		<PivotTable
			rows={loads}
			keys={{ row: 'lane', column: 'period', value: 'loads' }}
			rowHeader="Lane"
			aria-label="Loads by lane"
		/>
	)
}
