import { MapMarker, MapPlat } from 'ui/modules/map'
import { states } from '../data.ts'
import { lineHaul } from '../routes.ts'
import { useRoute } from '../use-route.ts'

export default function Basic() {
	const route = useRoute(lineHaul.start, lineHaul.end)

	return (
		<MapPlat
			aria-label="Line haul"
			geography={states}
			projection="albers-usa"
			animate
			legend="right"
		>
			{route && (
				<MapMarker
					label="LA → CHI"
					start={lineHaul.start}
					end={lineHaul.end}
					path={route.path}
					detail={route.detail}
				/>
			)}
		</MapPlat>
	)
}
