import type { Album, Pressing, RecordArtist, Release, Track } from '../types'
import { VINYL_FORMATS } from '../utilities/catalog-query'

/**
 * The reader of the answers of MusicBrainz. A person writes each field of its
 * catalog, so each reader checks the shape of a field, and leaves out a field
 * or a record that does not match.
 */

type Json = Record<string, unknown>

/** A date of the catalog that has a year: `1977`, `1977-02`, or `1977-02-04`. */
const DATE = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/

/** The fewest digits of a catalog number that can repeat the barcode. A shorter one is in a barcode by chance. */
const BARCODE_PART = 8

/** The most genres of a record. The catalog sorts them by votes, and the tail is noise. */
const MAX_GENRES = 5

function isRecord(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function records(value: unknown): Json[] {
	return Array.isArray(value) ? value.filter(isRecord) : []
}

/** The text of a field, or `undefined` for none. The catalog writes `[none]` or `[no label]` for a known absence. */
function text(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined

	const trimmed = value.trim()

	return trimmed === '' || /^\[.*\]$/.test(trimmed) ? undefined : trimmed
}

function date(value: unknown): string | undefined {
	return typeof value === 'string' && DATE.test(value) ? value : undefined
}

function readYear(day: string | undefined): number | undefined {
	return day === undefined ? undefined : Number(day.slice(0, 4))
}

/** The names of an artist credit, with the text that joins them, such as `Simon & Garfunkel`. */
function credit(value: unknown, name: (part: Json) => unknown): string | undefined {
	const names = records(value).map(
		(part) =>
			`${text(name(part)) ?? ''}${typeof part.joinphrase === 'string' ? part.joinphrase : ''}`,
	)

	return text(names.join(''))
}

/** The artists of an artist credit, in its order. */
function readArtists(value: unknown): RecordArtist[] {
	return records(value).flatMap((part) => {
		const id = isRecord(part.artist) ? text(part.artist.id) : undefined

		const name = text(part.name)

		return id && name ? [{ id, name }] : []
	})
}

/** The vinyl discs of a release, which can also hold a CD. */
function vinylDiscs(release: Json): Json[] {
	return records(release.media).filter(
		(disc) => typeof disc.format === 'string' && Object.hasOwn(VINYL_FORMATS, disc.format),
	)
}

/** Whether a catalog number repeats the barcode. */
function repeatsBarcode(number: string, barcode: string | undefined): boolean {
	const digits = number.replace(/[\s.-]/g, '')

	return /^\d+$/.test(digits) && digits.length >= BARCODE_PART && Boolean(barcode?.includes(digits))
}

/**
 * The label and the catalog number of a release. The catalog lists a
 * distributor as a label too, in no fixed order. The number of a distributor,
 * and of some reissues, repeats the barcode and is not on the spine, so another
 * number wins. A colored pressing can have the number of the album and one of
 * its own that continues it, such as `SOM 572LP` and `SOM 572LPES`. The second
 * one wins, because it tells the pressing apart.
 */
function readLabel(release: Json): Pick<Pressing, 'label' | 'catalogNumber'> {
	const barcode = text(release.barcode)

	const labels = records(release['label-info']).map((entry) => ({
		label: isRecord(entry.label) ? text(entry.label.name) : undefined,
		catalogNumber: text(entry['catalog-number']),
	}))

	/** 2 for a number that tells the pressing, 1 for another number, and 0 for none. */
	const rank = (number: string | undefined) => {
		if (number === undefined) return 0

		const continued = labels.some(
			({ catalogNumber }) => catalogNumber !== number && catalogNumber?.startsWith(number),
		)

		return continued || repeatsBarcode(number, barcode) ? 1 : 2
	}

	const [best] = labels.toSorted(
		(one, other) => rank(other.catalogNumber) - rank(one.catalogNumber),
	)

	return best ?? {}
}

/** One pressing, or `undefined` for a release with no id or no vinyl disc. */
function readPressing(release: Json): Pressing | undefined {
	const id = text(release.id)

	const [disc] = vinylDiscs(release)

	if (id === undefined || disc === undefined) return undefined

	return {
		id,
		releasedOn: date(release.date),
		country: text(release.country),
		...readLabel(release),
		format: VINYL_FORMATS[String(disc.format)],
		note: text(release.disambiguation),
	}
}

/** The album of a release and its title and artist, or `undefined` for a release without one of them. */
function readAlbum(release: Json): Omit<Album, 'pressings'> | undefined {
	const group = isRecord(release['release-group']) ? release['release-group'] : {}

	const id = text(group.id)

	const title = text(group.title) ?? text(release.title)

	const artist = credit(release['artist-credit'], (part) => part.name)

	return id && title && artist ? { id, title, artist } : undefined
}

/** The year of the first pressing with a date. */
function firstYear(pressings: readonly Pressing[]): number | undefined {
	const years = pressings.flatMap((pressing) => readYear(pressing.releasedOn) ?? [])

	return years.length > 0 ? Math.min(...years) : undefined
}

/** Whether a release is of a studio album, and not of a single, an EP, a live album, or a compilation. */
function isStudioAlbum(release: Json): boolean {
	const group = isRecord(release['release-group']) ? release['release-group'] : {}

	return group['primary-type'] === 'Album' && !Array.isArray(group['secondary-types'])
}

/**
 * The albums of a search answer, each with its pressings in the order of the
 * catalog. The studio albums are first, and of these the one with the most
 * pressings. Each result matches every word of the search, so its score does not tell
 * which one the reader means. A record that many people own has many pressings.
 */
export function readAlbums(body: unknown): Album[] {
	const albums = new Map<string, { album: Album; studio: boolean }>()

	for (const release of records(isRecord(body) ? body.releases : undefined)) {
		const pressing = readPressing(release)

		const album = readAlbum(release)

		if (pressing === undefined || album === undefined) continue

		const pressings = [...(albums.get(album.id)?.album.pressings ?? []), pressing]

		albums.set(album.id, {
			album: { ...album, year: firstYear(pressings), pressings },
			studio: isStudioAlbum(release),
		})
	}

	return [...albums.values()]
		.toSorted(
			(one, other) =>
				Number(other.studio) - Number(one.studio) ||
				other.album.pressings.length - one.album.pressings.length,
		)
		.map(({ album }) => album)
}

/** Whether the archive has the front cover of a release. */
function hasFrontCover(release: Json): boolean {
	const archive = release['cover-art-archive']

	return isRecord(archive) && archive.front === true
}

/** The vinyl pressings of an album that have a cover of their own. */
export function readCoveredPressings(body: unknown): Pressing[] {
	return records(isRecord(body) ? body.releases : undefined)
		.filter(hasFrontCover)
		.flatMap((release) => readPressing(release) ?? [])
}

/** The tracks of the vinyl discs of a release, in order. A track with no position has its number in the list. */
function readTracks(release: Json): Track[] {
	return vinylDiscs(release)
		.flatMap((disc) => records(disc.tracks))
		.flatMap((track, index): Track[] => {
			const title = text(track.title)

			if (title === undefined) return []

			const seconds = typeof track.length === 'number' ? Math.round(track.length / 1000) : undefined

			return [{ position: text(track.number) ?? String(index + 1), title, seconds }]
		})
}

/** The genres of a release and its album with the most votes, the most first. */
function readGenres(release: Json, group: Json): string[] {
	const votes = new Map<string, number>()

	for (const genre of [...records(release.genres), ...records(group.genres)]) {
		const name = text(genre.name)

		if (name === undefined) continue

		votes.set(name, Math.max(votes.get(name) ?? 0, Number(genre.count) || 0))
	}

	return [...votes]
		.toSorted(([, one], [, other]) => other - one)
		.slice(0, MAX_GENRES)
		.map(([name]) => name)
}

/** A release with its tracks, and whether the archive has its cover, or `undefined` when it is not a vinyl record. */
export function readRelease(
	body: unknown,
): { release: Omit<Release, 'cover'>; hasCover: boolean } | undefined {
	if (!isRecord(body)) return undefined

	const pressing = readPressing(body)

	const album = readAlbum(body)

	if (pressing === undefined || album === undefined) return undefined

	const group = isRecord(body['release-group']) ? body['release-group'] : {}

	return {
		release: {
			...pressing,
			albumId: album.id,
			title: text(body.title) ?? album.title,
			artist: album.artist,
			artistSort: credit(body['artist-credit'], (part) =>
				isRecord(part.artist) ? part.artist['sort-name'] : undefined,
			),
			artists: readArtists(body['artist-credit']),
			year: readYear(date(group['first-release-date'])),
			barcode: text(body.barcode),
			discs: vinylDiscs(body).length,
			genres: readGenres(body, group),
			tracks: readTracks(body),
		},
		hasCover: hasFrontCover(body),
	}
}
