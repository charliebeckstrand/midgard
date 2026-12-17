import type { LngLat } from 'ui/modules/map'
import { MapPlat, MapRoute } from 'ui/modules/map'
import { states } from '../data.ts'
import { corridors } from '../routes.ts'
import { useRoute } from '../use-route.ts'

// A route that follows the roads, or a straight line when the server gives no
// road. It mounts when the line is in.
function RoutedLine({ label, start, end }: { label: string; start: LngLat; end: LngLat }) {
	const route = useRoute(start, end)

	if (route === null) return null

	return <MapRoute label={label} path={route.path} detail={route.detail} />
}

export default function Basic() {
	return (
		<MapPlat
			aria-label="Long-haul corridors"
			geography={states}
			projection="albers-usa"
			animate
			legend="right"
		>
			{corridors.map((corridor) => (
				<RoutedLine
					key={corridor.abbreviation}
					label={corridor.abbreviation}
					start={corridor.start}
					end={corridor.end}
				/>
			))}
		</MapPlat>
	)
}
