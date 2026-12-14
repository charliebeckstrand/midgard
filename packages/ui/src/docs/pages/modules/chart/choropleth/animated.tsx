import { ChoroplethChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import states from 'us-atlas/states-10m.json'
import { stateLabel } from '../../../../data/us-states.ts'
import { customersByState, heat } from '../data.ts'

export default function Animated() {
	const { formatNumber } = useIntl()

	return (
		<ChoroplethChart
			aria-label="Customers by state"
			geography={states}
			projection="albers-usa"
			legend="range"
			data={customersByState}
			series={[
				{
					regionKey: 'state',
					valueKey: 'customers',
					colorRange: heat,
					colorName: 'Customers',
				},
			]}
			regionId={(feature) => String(feature.properties?.name)}
			regionLabel={stateLabel}
			formatValue={(value) => formatNumber(value, { maximumFractionDigits: 0 })}
			animate
		/>
	)
}
