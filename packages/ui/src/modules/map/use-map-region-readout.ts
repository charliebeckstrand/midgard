'use client'

import { useMemo } from 'react'
import { useLocale } from '../../providers/locale/context'
import { readoutFormat } from '../../utilities/format-number'
import type { MapCategoryMeta } from './engine/map-region/category'
import { regionCategoryIndexes, resolveCategories } from './engine/map-region/category'
import type { MapRegionData, MapRegionDetail } from './engine/map-region/data'
import { rowsByRegion } from './engine/map-region/data'
import { defaultRegionLabel } from './engine/map-region/identity'
import { regionValueJoin, resolveValueBins } from './engine/map-region/value'
import type { MapFeature } from './engine/types'

/** The names a map with no rows resolves to: one shared array, never rebuilt. @internal */
const EMPTY_NAMES: string[] = []

/** The resolved categorical or numeric readout behind the regions. @internal */
type MapRegionReadout = {
	categoryMetas: MapCategoryMeta[]
	regionNames: string[]
	/** Each region's category / bin index, `null` where no datum matches. */
	regionCategory: (number | null)[]
	/** Each region's own formatted value in the numeric (choropleth) mode. It is
	 * the tooltip and table readout, distinct from its bin's range label. It is
	 * `null` in categorical mode, and wherever no datum matches. */
	regionValues: (string | null)[]
	/** Each region's raw number in the numeric (choropleth) mode. The range
	 * legend's arrow marks it on the continuous bar. It is `null` in categorical
	 * mode, and wherever no datum matches. */
	regionNumbers: (number | null)[]
	/** The detail lines of each region, `null` on a map with no `regionDetail`. */
	regionDetails: (readonly MapRegionDetail[])[] | null
	/** The numeric value extent in the numeric (choropleth) mode; `null` otherwise. Feeds the range legend. */
	domain: [number, number] | null
	/** The class edges the bins assign by under `'quantile'` binning; absent otherwise. Feeds the range legend. */
	thresholds?: number[]
	/**
	 * Writes a value: the map's `formatValue`, else the readout format of the
	 * charts (`readoutFormat`). The readout and the range legend read this one
	 * format.
	 */
	format: (value: number) => string
}

/**
 * The rows that the regions on the map join: for each region id, its row in
 * `rows` ({@link rowsByRegion}). A row that matches no region, such as a total,
 * draws nothing. An earlier row with the same id as a later row draws nothing
 * too. Neither row must stretch the color scale of the regions.
 *
 * @internal
 */
function joinedRows<T>(rows: ReadonlyMap<string, T>, regionIds: readonly string[]): T[] {
	return [...new Set(regionIds)].flatMap((id) => {
		const datum = rows.get(id)

		return datum === undefined ? [] : [datum]
	})
}

/**
 * Resolves the categories or choropleth bins and matches each region to its bin.
 *
 * @remarks Takes the region data whole, because the union's branches are
 * exclusive only while the object holds together. `MapPlat` hands it its own
 * props, whose identity React mints fresh on every render. So the fields come
 * apart in the signature, and the memo below depends on each one. Never depend
 * on the object itself, which would re-join every region on every render.
 * @internal
 */
export function useMapRegionReadout<T>(
	features: MapFeature[],
	{
		data,
		regionKey,
		categoryKey,
		categories,
		valueKey,
		colorRange,
		bins,
		binning,
		colorDomain,
		formatValue,
		regionDetail,
	}: MapRegionData<T>,
	/** Region identities, resolved by the caller: the join key every branch below matches rows on. */
	regionIds: string[],
	regionLabel: ((feature: MapFeature) => string) | undefined,
	/**
	 * Whether a reader beyond the rows wants the name of every region: the
	 * `nameRegions` readout, the keyboard cursor of a map that picks regions, or
	 * the table row of a selected region.
	 */
	nameAll: boolean,
): MapRegionReadout {
	// A map with rows shows a region's name: the table prints them and the tooltip
	// titles with them, and both fall silent where nothing matched. So a backdrop
	// map skips the pass rather than naming three thousand counties for readers
	// that discard the answer, unless `nameAll` asks for exactly that: the
	// `nameRegions` readout, or a cursor that speaks the name of each region it
	// stands on, both of which want a name where no row matched.
	// Keyed on whether rows were passed at all, never on the array: an inline
	// `data={[…]}` hands a fresh one every render, and this must not re-map the
	// atlas behind it.
	const named = data !== undefined || nameAll

	// The default of the chart family, in the ambient locale, so a bare map and a
	// `ChoroplethChart` write the same rows alike.
	const { locale } = useLocale()

	const format = formatValue ?? readoutFormat(locale)

	const regionNames = useMemo(
		() => (named ? features.map(regionLabel ?? defaultRegionLabel) : EMPTY_NAMES),
		[features, regionLabel, named],
	)

	// One resolution: the numeric branch bins by value along a ramp, the
	// categorical branch resolves slot and raw colors, and a data-less map leaves every
	// region on the neutral fill. Both branches emit the same meta + index shape,
	// so the regions, legend, tooltip, and table read either unchanged.
	const readout = useMemo<
		Omit<MapRegionReadout, 'regionNames' | 'regionDetails' | 'format'>
	>(() => {
		// The all-null column, shared by every field a branch leaves empty:
		// nothing downstream mutates the readout arrays, so one allocation
		// serves them all.
		const noValues = regionIds.map(() => null)

		// Every region on the neutral fill: what a data-less map reads, and what
		// data carrying neither a value nor a category key falls through to.
		const neutral = {
			categoryMetas: [],
			regionCategory: noValues,
			regionValues: noValues,
			regionNumbers: noValues,
			domain: null,
		}

		if (data === undefined || regionKey === undefined) return neutral

		// One lookup for each update. The scale and the join of a mode read the
		// same rows from it.
		const rows = rowsByRegion(data, regionKey)

		if (valueKey !== undefined && colorRange !== undefined) {
			const {
				metas,
				domain,
				assign,
				thresholds: edges,
			} = resolveValueBins(joinedRows(rows, regionIds), valueKey, {
				colorRange,
				bins,
				binning,
				domain: colorDomain,
				format,
			})

			// One joined pass: each region's bin (its color), its own formatted
			// readout (the tooltip and table show "2,088", not the bin's "1–135"),
			// and its raw number (the range legend's arrow).
			return {
				categoryMetas: metas,
				...regionValueJoin(regionIds, rows, valueKey, assign, format),
				domain,
				thresholds: edges,
			}
		}

		if (categoryKey !== undefined) {
			const metas = resolveCategories(data, categoryKey, categories)

			// Categorical mode reads the category label off the meta; no separate value.
			return {
				...neutral,
				categoryMetas: metas,
				regionCategory: regionCategoryIndexes(regionIds, rows, categoryKey, metas),
			}
		}

		return neutral
	}, [
		data,
		regionKey,
		categoryKey,
		categories,
		valueKey,
		colorRange,
		bins,
		binning,
		colorDomain,
		format,
		regionIds,
	])

	const regionDetails = useMemo(() => {
		if (data === undefined || regionDetail === undefined) return null

		const rows = rowsByRegion(data, regionKey)

		return regionIds.map((id) => {
			const row = rows.get(id)

			return row === undefined ? [] : regionDetail(row)
		})
	}, [data, regionKey, regionDetail, regionIds])

	return { ...readout, regionNames, regionDetails, format }
}
