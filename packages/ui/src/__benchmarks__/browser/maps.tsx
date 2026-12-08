/**
 * The mount/update/destroy adapters of the ui map, with the contract of the
 * chart adapters: `MapPlat` renders through React (`createRoot` +
 * `flushSync`). Each map draws the prepared `us-atlas` geometry (see
 * `map-fixtures.ts`) into the same fixed 800×450 box, with the animations off
 * and the `albers-usa` projection. The rows join to the regions by FIPS id.
 */

import { MapPlat } from '../../modules/map'
import type { MapCategory } from '../../modules/map/engine/types'
import type { Subject } from './charts'
import { HEIGHT, WIDTH, reactSubject } from './charts'
import type { MapAtlas, ValueData, ZoneData } from './map-fixtures'
import { VALUE_MAX, VALUE_RAMP, ZONES } from './map-fixtures'

/**
 * The explicit category order. An update then recolors the regions, and does
 * not also derive the legend from the new rows again, or change its order.
 */
const UI_CATEGORIES: MapCategory[] = ZONES.map((zone) => ({ value: zone }))

/** The categorical zone map over one prepared atlas. */
export function zoneMaps(atlas: MapAtlas): Subject<ZoneData>[] {
	return [
		reactSubject('ui MapPlat', (data) => (
			<MapPlat
				aria-label="Bench map"
				geography={atlas.topology}
				projection="albers-usa"
				data={data.rows}
				regionKey="fips"
				categoryKey="zone"
				categories={UI_CATEGORIES}
				width={WIDTH}
				height={HEIGHT}
			/>
		)),
	]
}

/** The numeric choropleth map over one prepared atlas. */
export function choroplethMaps(atlas: MapAtlas): Subject<ValueData>[] {
	return [
		reactSubject('ui MapPlat', (data) => (
			<MapPlat
				aria-label="Bench map"
				geography={atlas.topology}
				projection="albers-usa"
				data={data.rows}
				regionKey="fips"
				valueKey="value"
				colorRange={VALUE_RAMP}
				colorDomain={[0, VALUE_MAX]}
				width={WIDTH}
				height={HEIGHT}
			/>
		)),
	]
}

/** The regions that one selection holds, by FIPS id. */
export type SelectionData = { selected: readonly string[] }

/**
 * The zone map over one prepared atlas, with fixed rows and the selection as
 * the data. An update then moves the selection alone, and the rows, the
 * geometry, and the legend stay as they are.
 */
export function selectionMaps(atlas: MapAtlas, zones: ZoneData): Subject<SelectionData>[] {
	return [
		reactSubject('ui MapPlat', (data) => (
			<MapPlat
				aria-label="Bench map"
				geography={atlas.topology}
				projection="albers-usa"
				data={zones.rows}
				regionKey="fips"
				categoryKey="zone"
				categories={UI_CATEGORIES}
				width={WIDTH}
				height={HEIGHT}
				selectedRegions={data.selected}
			/>
		)),
	]
}
