import { useEffect, useMemo, useState } from 'react'
import type { LngLat, MapRouteAnswer } from 'ui/modules/map'
import { fetchOsrmRoute } from 'ui/modules/map'
import { useIntl } from 'ui/primitives/intl'
import { getOrCompute } from '../../../../utilities/get-or-compute.ts'
import { miles } from './data.ts'

// The answer for each pair of places, so a second mount of a map, such as on
// a return to its tab, sends no request. A failed answer leaves the cache, so
// the next mount asks again.
const answers = new Map<string, Promise<MapRouteAnswer>>()

function answerFor(start: LngLat, end: LngLat): Promise<MapRouteAnswer> {
	const key = `${start};${end}`

	return getOrCompute(answers, key, () =>
		fetchOsrmRoute([start, end]).then((result) => {
			if (!result.ok) answers.delete(key)

			return result
		}),
	)
}

/** The line of a route: its `path`, and its length as the `detail` of the mark. */
export type RouteLine = { path: LngLat[]; detail?: string }

/**
 * The line between two places, or `null` while the road loads. The line
 * follows the road from the OSRM demo server, with its length in miles. When
 * the server gives no road, the line is straight and has no length. An example
 * mounts its mark only when the line is in. Thus no straight line shows first,
 * and the line then draws itself in under `animate`.
 *
 * @remarks
 * The demo server is free, and it limits the rate of requests. An app sends
 * `fetchOsrmRoute` to an OSRM server of its own with the `baseUrl` option.
 */
export function useRoute(start: LngLat, end: LngLat): RouteLine | null {
	const intl = useIntl()

	const [answer, setAnswer] = useState<MapRouteAnswer | null>(null)

	useEffect(() => {
		let live = true

		answerFor(start, end).then((next) => {
			if (live) setAnswer(next)
		})

		return () => {
			live = false
		}
	}, [start, end])

	return useMemo(() => {
		if (answer === null) return null

		if (!answer.ok) return { path: [start, end] }

		return { path: answer.route.path, detail: miles(answer.route.distanceMeters, intl) }
	}, [answer, start, end, intl])
}
