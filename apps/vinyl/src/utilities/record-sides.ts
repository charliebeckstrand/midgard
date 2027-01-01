import type { Track } from '../types'

/** One side of a record, such as `A`, with its tracks. */
export type RecordSide = {
	/** The letter of the side. The tracks of a record with no known side have none. */
	name?: string
	tracks: Track[]
}

/** One disc of an album, with its sides in playing order. */
export type RecordDisc = { sides: RecordSide[] }

/**
 * The position of a track on vinyl: the letter of its side, and a number of the disc that
 * some pressings put before it, such as `A1`, `AA`, `2-C1`, and `LP2-C1`.
 */
const POSITION = /^(?:(?:LP|DISC)?\s*(\d+)[-.\s]\s*)?([A-Z]|AA)(?:[\d.\-\s].*)?$/i

/** The disc and the side of a position, or `undefined` when the position does not name a side. */
function readPosition(position: string) {
	const [, disc, letter] = POSITION.exec(position.trim()) ?? []

	if (letter === undefined) return undefined

	const side = letter.toUpperCase()

	// Two sides are on each disc: A and B on the first, C and D on the second. AA is the back of A.
	const pair = side === 'AA' ? 0 : Math.floor((side.charCodeAt(0) - 65) / 2)

	return { disc: disc ?? `pair ${pair}`, side }
}

/**
 * The discs of an album, from the positions of its tracks. A track with no position, such as
 * a part of a suite, is on the side of the track before it.
 *
 * @remarks When a position does not name a side, such as `1` or `CD1-2`, the album has one
 * disc with all the tracks and no side. A wrong split is worse than none.
 */
export function splitDiscs(tracks: readonly Track[]): RecordDisc[] {
	const discs = new Map<string, Map<string, Track[]>>()

	let place: ReturnType<typeof readPosition>

	for (const track of tracks) {
		if (track.position.trim() !== '') place = readPosition(track.position)

		if (place === undefined) return [{ sides: [{ tracks: [...tracks] }] }]

		const sides = discs.get(place.disc) ?? new Map<string, Track[]>()

		discs.set(place.disc, sides.set(place.side, [...(sides.get(place.side) ?? []), track]))
	}

	if (discs.size === 0) return [{ sides: [] }]

	return [...discs.values()].map((sides) => ({
		sides: [...sides].map(([name, held]) => ({ name, tracks: held })),
	}))
}
