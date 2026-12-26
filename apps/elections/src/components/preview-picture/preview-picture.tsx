import type { ShapePaths } from '../../server/shape-paths'
import { WINNER_CATEGORIES } from '../../utilities/results'
import { partyInk } from './ink'

/** The text color of the regions with no called result. */
const NEUTRAL = partyInk('zinc')

/** The box that the map fits in, in px. It leaves an inset in the picture (`PREVIEW_SIZE`). */
const BOX = { width: 1100, height: 550 }

/** One color of the map: the shapes that take it, and how they take it. */
type Layer = { key: string; ink: string; path: string; fill?: string; opacity?: number }

/** Props for {@link PreviewPicture}. */
export type PreviewPictureProps = {
	shapes: ShapePaths
	/** The Winner category of each region that has a race, by FIPS code. */
	winners: ReadonlyMap<string, string | null>
}

/**
 * The picture of a link preview: a map on a white ground, with no words, because
 * the message app shows the title under it. Only a region with a called result has a
 * color, because the picture stays in a message after the count moves. A lead
 * is neutral here, and the maps of the app show it in a soft tone. A region
 * with no race is fainter than a region with no call.
 *
 * `ImageResponse` colors text only, so each color is one layer whose shapes
 * take the color of its text. It also stretches a shape to the size of its
 * `<svg>`, so that size has the ratio of the shapes.
 */
export function PreviewPicture({ shapes, winners }: PreviewPictureProps) {
	const categories = WINNER_CATEGORIES.filter((category) => category.tone !== 'soft')

	const data = (has: (fips: string) => boolean) =>
		[...shapes.paths].flatMap(([fips, path]) => (has(fips) ? [path] : [])).join('')

	const wins = (value: string) => data((fips) => winners.get(fips) === value)

	const layers: Layer[] = [
		{ key: 'empty', ink: NEUTRAL, opacity: 0.15, path: data(() => true) },
		{ key: 'open', ink: NEUTRAL, opacity: 0.4, path: data((fips) => winners.has(fips)) },
		...categories.map(({ value, color = 'zinc' }) => ({
			key: value,
			ink: partyInk(color),
			path: wins(value),
		})),
		...categories.flatMap(({ value, stripes }) =>
			stripes === undefined
				? []
				: [
						{
							key: `${value} stripes`,
							ink: partyInk(stripes),
							path: wins(value),
							fill: 'url(#stripes)',
						},
					],
		),
	]

	const mapWidth = Math.min(BOX.width, BOX.height * shapes.aspect)

	const mapHeight = mapWidth / shapes.aspect

	return (
		<div tw="flex w-full h-full items-center justify-center bg-white">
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
