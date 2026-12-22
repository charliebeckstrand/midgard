import type { MapPlatCategoricalProps } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import type { StateZone } from './data.ts'
import { stateName, states, timezones, zoneCategories } from './data.ts'

export default function MapPlayground(props: MapPlatCategoricalProps<StateZone>) {
	return (
		<MapPlat
			{...props}
			aria-label="US time zones"
			geography={states}
			projection="albers-usa"
			data={timezones}
			regionKey="state"
			categoryKey="zone"
			colorName="Time zone"
			categories={zoneCategories}
			regionId={stateName}
			animate
			legend="right"
		/>
	)
}
