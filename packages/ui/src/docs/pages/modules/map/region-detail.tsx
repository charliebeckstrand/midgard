import type { MapRegionDetail } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import { stateName, states, timezones, zoneCategories, zoneOffsets } from './data.ts'

function offsets({ zone }: (typeof timezones)[number]): MapRegionDetail[] {
	const offset = zoneOffsets[zone]

	return offset === undefined
		? []
		: [
				{ value: offset.standard, label: 'standard' },
				{ value: offset.daylight, label: 'daylight' },
			]
}

export default function RegionDetail() {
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
			regionDetail={offsets}
			legend="right"
		/>
	)
}
