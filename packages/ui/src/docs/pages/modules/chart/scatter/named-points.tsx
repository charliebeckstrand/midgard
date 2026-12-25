import { ScatterChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import { stops } from '../data.ts'

// The readouts name the city of each stop beside its value.
export default function NamedPoints() {
	const { formatNumber } = useIntl()

	return (
		<ScatterChart
			aria-label="Dwell time by stop distance, by city"
			data={stops}
			series={[{ xKey: 'distance', yKey: 'dwell', nameKey: 'city', yName: 'Dwell' }]}
			axes={{ x: { format: (value) => formatNumber(value, { style: 'unit', unit: 'mile' }) } }}
		/>
	)
}
