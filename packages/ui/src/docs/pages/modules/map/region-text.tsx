import type { MapFeature } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import { stateCodes, stateName, states, timezones, zoneCategories } from './data.ts'

const stateCode = (state: MapFeature) => stateCodes[stateName(state)]

export default function RegionText() {
	return (
		<MapPlat
			aria-label="US time zones"
			geography={states}
			projection="albers-usa"
			data={timezones}
			regionKey="state"
			categoryKey="zone"
			colorName="Time zone"
			categories={zoneCategories}
			regionId={stateName}
			regionText={stateCode}
			// A zoom gives room to a code that has none at the fit.
			zoom
			legend="right"
		/>
	)
}
