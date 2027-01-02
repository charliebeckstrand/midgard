import type { VinylRecord } from '../types'

/**
 * The color of each copy whose album the collection also has in another color, by the id of the
 * record. Such copies have the same title and artist, and often the same cover. A copy with no
 * color is different from one with a color, and has no entry.
 */
export function distinctColors(records: readonly VinylRecord[]): ReadonlyMap<string, string> {
	const colorsByAlbum = new Map<string, Set<string | undefined>>()

	for (const { albumId, color } of records) {
		const colors = colorsByAlbum.get(albumId)

		if (colors) colors.add(color)
		else colorsByAlbum.set(albumId, new Set([color]))
	}

	const distinct = new Map<string, string>()

	for (const { id, albumId, color } of records) {
		if (color && (colorsByAlbum.get(albumId)?.size ?? 0) > 1) distinct.set(id, color)
	}

	return distinct
}
