import { foldText } from 'ui/core'
import type { Track } from '../types'

/** A title in the form that a comparison takes, because two pressings can write its case and its signs in two ways. */
function titleKey(title: string): string {
	// A title of signs only, such as `?`, keeps them.
	return (
		foldText(title)
			.replace(/[^\p{L}\p{N}]+/gu, ' ')
			.trim() || title
	)
}

/**
 * The tracks of a pressing, each with the length of the track of the album that has
 * the same title. Two tracks with one title, such as `Interlude`, take their lengths in
 * the order of the album. A track that the album does not have stays as it is.
 */
export function fillLengths(tracks: readonly Track[], album: readonly Track[]): Track[] {
	const lengths = new Map<string, (number | undefined)[]>()

	for (const { title, seconds } of album) {
		const key = titleKey(title)

		lengths.set(key, [...(lengths.get(key) ?? []), seconds])
	}

	return tracks.map((track) => ({
		...track,
		seconds: track.seconds ?? lengths.get(titleKey(track.title))?.shift(),
	}))
}
