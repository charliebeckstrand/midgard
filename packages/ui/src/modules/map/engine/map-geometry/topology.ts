/**
 * The engine's entry to prop-supplied geography. TopoJSON and GeoJSON both
 * normalize to one flat feature list here, so nothing downstream asks which
 * form the atlas arrived in.
 */

import { feature } from 'topojson-client'
import type { MapFeature, MapGeography, MapTopology } from '../types'

/**
 * The topology object a name selects, defaulting to the first key: atlas
 * packages lead with their primary layer. `undefined` where the name selects
 * nothing.
 *
 * The default is a public contract (see `MapTopology`), so it is resolved here
 * alone. Every reader of an atlas must land on the same layer: the geography
 * the plat draws, and the codes a territory is cut from. Otherwise one would
 * draw a different map than the other cuts.
 *
 * @internal
 */
export function topologyObject(
	topology: MapTopology,
	objectName: string | undefined,
): object | undefined {
	const name = objectName ?? Object.keys(topology.objects)[0]

	return name === undefined ? undefined : topology.objects[name]
}

/**
 * Decodes one object of a topology to a feature list. `topojson-client` returns
 * a collection for a geometry collection and a lone feature for a lone geometry,
 * and no caller cares which.
 *
 * @internal
 */
export function decodedFeatures(topology: MapTopology, object: object): MapFeature[] {
	const decoded = feature(
		topology as unknown as Parameters<typeof feature>[0],
		object as Parameters<typeof feature>[1],
	)

	return (decoded.type === 'FeatureCollection'
		? decoded.features
		: [decoded]) as unknown as MapFeature[]
}

/**
 * Normalizes prop-supplied geography to a flat feature list: a TopoJSON
 * topology decodes its named object, a GeoJSON collection passes its features
 * through. An unknown object name yields no features.
 *
 * @internal
 */
export function geographyFeatures(geography: MapGeography, objectName?: string): MapFeature[] {
	if ('features' in geography) return geography.features

	const object = topologyObject(geography, objectName)

	return object ? decodedFeatures(geography, object) : []
}
