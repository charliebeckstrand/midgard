import { Grid } from 'ui/modules/grid'
import { sales, salesColumns } from './data.tsx'

export default function AggregationAndTotals() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'Sales' }}
			columns={salesColumns}
			rows={sales}
			getKey={(row) => row.id}
			groupBy={{ value: 'region' }}
			groupTotalRow
			grandTotalRow
		/>
	)
}
