/**
 * Maps of SVG geography with points, routes, and geofences.
 *
 * @packageDocumentation
 */

export type { MapSeriesColor } from '../../recipes/kata/map'
export type { MapLegendInput } from './engine/map-legend/plan'
export { binEmphasisId } from './engine/map-region/category'
export type { MapRegionDetail } from './engine/map-region/data'
export type { MapRouteFailure, MapRouteFailureKind } from './engine/map-routing/failure'
export { type FetchOsrmRouteOptions, fetchOsrmRoute } from './engine/map-routing/osrm'
export type { MapRouteAnswer, MapRouteResult } from './engine/map-routing/result'
export type { MapZipSelection } from './engine/map-zip/selection'
export type { MapZoomModifier, MapZoomOptions } from './engine/map-zoom/input'
export type { MapTransform } from './engine/map-zoom/transform'
export type {
	DataKey,
	LngLat,
	MapAspectRatio,
	MapCategory,
	MapFeature,
	MapFeatureCollection,
	MapGeography,
	MapLegendPlacement,
	MapNamedProjection,
	MapOverlaySelection,
	MapPointShape,
	MapPolygons,
	MapProjection,
	MapShape,
	MapTopology,
	MapZoomControlsPlacement,
} from './engine/types'
export { MapGeofence, type MapGeofenceProps } from './map-geofence'
export { MapMarker, type MapMarkerProps } from './map-marker'
export {
	MapPlat,
	type MapPlatCategoricalProps,
	type MapPlatNoDataProps,
	type MapPlatNumericProps,
	type MapPlatProps,
} from './map-plat'
export { MapPoint, type MapPointProps } from './map-point'
export {
	type MapPointDatum,
	MapPoints,
	type MapPointsClusterOptions,
	type MapPointsPick,
	type MapPointsProps,
} from './map-points'
export { MapRoute, type MapRouteProps } from './map-route'
export { MapSkeleton, type MapSkeletonProps } from './map-skeleton'
export { type MapCoverage, type MapCoverageOptions, useMapCoverage } from './use-map-coverage'
export type { MapOverlayProps } from './use-map-overlay'
