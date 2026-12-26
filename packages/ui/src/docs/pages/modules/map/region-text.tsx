import type { MapFeature } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import { stateCodes, stateName, states } from './data.ts'

const northeast = {
	...states,
	features: states.features.filter((state) =>
		['ME', 'NH', 'VT', 'MA', 'RI', 'CT', 'NY', 'NJ', 'PA'].includes(
			stateCodes[stateName(state)] ?? '',
		),
	),
}

const stateCode = (state: MapFeature) => stateCodes[stateName(state)]

export default function RegionText() {
	return (
		<MapPlat
			aria-label="States of the Northeast"
			geography={northeast}
			projection="albers-usa"
			nameRegions
			regionText={stateCode}
		/>
	)
}
