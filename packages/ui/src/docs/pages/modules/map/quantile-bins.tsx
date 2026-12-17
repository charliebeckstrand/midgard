import { MapPlat } from 'ui/modules/map'
import { useIntl } from 'ui/primitives/intl'
import { stateLabel } from '../../../data/us-states.ts'
import { customersByState, heat } from '../chart/data.ts'
import { stateName, states } from './data.ts'

// A `valueKey` in place of a `categoryKey` colors each state by a number. The
// quantile binning puts the same count of states in each of the five bins, so the few large
// states do not take the whole scale.
// A touch reads no values from a map. `ChoroplethChart` draws the same map, and
// the View data item of its long-press menu shows the values in a table.
export default function QuantileBins() {
	const { formatNumber } = useIntl()

	return (
		<MapPlat
			aria-label="Customers by state"
			geography={states}
			projection="albers-usa"
			data={customersByState}
			regionKey="state"
			valueKey="customers"
			colorRange={heat}
			bins={5}
			binning="quantile"
			colorName="Customers"
			regionId={stateName}
			regionLabel={stateLabel}
			formatValue={(value) => formatNumber(value, { maximumFractionDigits: 0 })}
			legend="right"
		/>
	)
}
