import { MapPlat } from 'ui/modules/map'
import { stateName, states, timezones, zoneCategories } from './data.ts'

export default function MapPlayground() {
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
			animate
			legend="right"
		/>
	)
}
