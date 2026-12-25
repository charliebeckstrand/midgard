import type { ShapePaths } from '../../server/shape-paths'
import { WINNER_CATEGORIES } from '../../utilities/results'
import { partyInk } from './ink'

/** The text color of the regions with no called result. */
const NEUTRAL = partyInk('zinc').text

/** One color of the map: the shapes that take it, and how they take it. */
type Layer = { key: string; ink: string; path: string; fill?: string; opacity?: number }

/** Props for {@link PictureMap}. */
export type PictureMapProps = {
	shapes: ShapePaths
	/** The Winner category of each region that has a race, by FIPS code. */
	winners: ReadonlyMap<string, string | null>
	/** The size of the box that the map fits in, in px. */
	width: number
	height: number
}

/**
 * The map of a preview picture. Only a region with a called result has a
 * color, because the picture stays in a message after the count moves. A lead
 * is neutral here, and the maps of the app show it in a soft tone. A region
 * with no race is fainter than a region with no call.
 *
 * `ImageResponse` colors text only, so each color is one layer whose shapes
 * take the color of its text. It also stretches a shape to the size of its
 * `<svg>`, so that size has the ratio of the shapes.
 */
export function PictureMap({ shapes, winners, width, height }: PictureMapProps) {
	const categories = WINNER_CATEGORIES.filter((category) => category.tone !== 'soft')

	const data = (has: (fips: string) => boolean) =>
		[...shapes.paths].flatMap(([fips, path]) => (has(fips) ? [path] : [])).join('')

	const wins = (value: string) => data((fips) => winners.get(fips) === value)

	const layers: Layer[] = [
		{ key: 'empty', ink: NEUTRAL, opacity: 0.15, path: data(() => true) },
		{ key: 'open', ink: NEUTRAL, opacity: 0.4, path: data((fips) => winners.has(fips)) },
		...categories.map(({ value, color = 'zinc' }) => ({
			key: value,
			ink: partyInk(color).text,
			path: wins(value),
		})),
		...categories.flatMap(({ value, stripes }) =>
			stripes === undefined
				? []
				: [
						{
							key: `${value} stripes`,
							ink: partyInk(stripes).text,
							path: wins(value),
							fill: 'url(#stripes)',
						},
					],
		),
	]

	const mapWidth = Math.min(width, height * shapes.aspect)

	const mapHeight = mapWidth / shapes.aspect

	return (
		<div tw="flex items-center justify-center" style={{ width, height }}>
			<div tw="flex relative" style={{ width: mapWidth, height: mapHeight }}>
				{layers
					.filter((layer) => layer.path !== '')
					.map(({ key, ink, path, fill = 'currentColor', opacity }) => (
						<div key={key} tw={`flex absolute ${ink}`}>
							<svg aria-hidden="true" width={mapWidth} height={mapHeight} viewBox={shapes.viewBox}>
								<defs>
									<pattern
										id="stripes"
										width="12"
										height="12"
										patternUnits="userSpaceOnUse"
										patternTransform="rotate(45)"
									>
										<rect width="6" height="12" fill="currentColor" />
									</pattern>
								</defs>

								<path
									d={path}
									fill={fill}
									fillOpacity={opacity}
									stroke="white"
									strokeWidth={shapes.unit}
								/>
							</svg>
						</div>
					))}
			</div>
		</div>
	)
}
