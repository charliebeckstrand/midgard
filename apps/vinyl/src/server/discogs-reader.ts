import { foldText } from 'ui/core'
import type {
	Album,
	Pressing,
	RecordArtist,
	Release,
	Track,
	VinylFormat,
	VinylGrade,
	VinylRecord,
} from '../types'
import { splitNote } from '../utilities/pressing-text'

/** An artist as Discogs credits it. */
type CreditJson = {
	id: number
	name: string
	/** The name on the sleeve, when it is not `name`. */
	anv?: string
	/** The text between this name and the next one, such as `&`. */
	join?: string
}

/** One format of a release: some discs that are the same, or a box. */
type FormatJson = {
	name: string
	qty?: string
	/** What a person typed about the discs, which is mostly the color. */
	text?: string
	descriptions?: string[]
}

type LabelJson = { name: string; catno?: string }

/** One copy in the collection of a Discogs user. */
export type CopyJson = {
	id: number
	instance_id: number
	folder_id: number
	date_added: string
	rating: number
	notes?: { field_id: number; value: string }[]
	basic_information: {
		master_id?: number
		title: string
		year?: number
		thumb?: string
		cover_image?: string
		artists: CreditJson[]
		labels: LabelJson[]
		formats: FormatJson[]
		genres?: string[]
		styles?: string[]
	}
}

/** The number that Discogs puts after a name that two artists or labels have, such as `Nirvana (2)`. */
const NAMESAKE = /\s\(\d+\)$/

/** The folder of each record that is in no other one. */
export const NO_FOLDER_ID = 1

/** The ids of the fields that Discogs gives each collection. */
export const FIELD_IDS = { mediaCondition: 1, sleeveCondition: 2, notes: 3 } as const

/** The options of the condition fields. The sleeve has two more, which are no grade. */
export const GRADE_OPTIONS: Readonly<Record<VinylGrade, string>> = {
	M: 'Mint (M)',
	NM: 'Near Mint (NM or M-)',
	'VG+': 'Very Good Plus (VG+)',
	VG: 'Very Good (VG)',
	'G+': 'Good Plus (G+)',
	G: 'Good (G)',
	F: 'Fair (F)',
	P: 'Poor (P)',
}

/** A name without the number that tells it from its namesakes. */
export function readName(name: string): string {
	return name.replace(NAMESAKE, '')
}

/** A title with single spaces. People type the titles, some with a space at the end. */
export function readTitle(title: string): string {
	return title.trim().replace(/\s+/g, ' ')
}

/** The credit of a release as its sleeve has it, and the artists that it names. */
export function readCredit(credits: readonly CreditJson[]): {
	artist: string
	artists: RecordArtist[]
} {
	const artists = credits.map(({ id, name, anv }) => ({
		id: String(id),
		name: anv || readName(name),
	}))

	const artist = artists
		.map(({ name }, index) => {
			if (index === artists.length - 1) return name

			const join = credits[index]?.join?.trim() || ','

			return join === ',' ? `${name}, ` : `${name} ${join} `
		})
		.join('')

	return { artist, artists }
}

/** The size that the descriptions of a format name. An LP is 12 inches, unless they name another size. */
export function readSize(descriptions: readonly string[] = []): VinylFormat | undefined {
	if (descriptions.includes('7"')) return '7-inch'

	if (descriptions.includes('10"')) return '10-inch'

	return descriptions.some((text) => text === '12"' || text === 'LP') ? '12-inch' : undefined
}

/** The size of the discs of a release, how many there are, and what a person typed about them. */
export function readFormats(formats: readonly FormatJson[]) {
	const vinyl = formats.filter(({ name }) => name === 'Vinyl')

	const texts = formats.flatMap(({ text }) => text?.trim() || [])

	return {
		format: vinyl.map(({ descriptions }) => readSize(descriptions)).find(Boolean),
		discs: vinyl.reduce((sum, { qty }) => sum + (Number(qty) || 1), 0) || 1,
		note: [...new Set(texts)].join(', ') || undefined,
	}
}

/** The first label of a release and its number. Discogs writes `none` for no number. */
export function readLabel([label]: readonly LabelJson[]) {
	const { name, catno } = label ?? {}

	return {
		label: name && readName(name),
		catalogNumber: catno === 'none' ? undefined : catno || undefined,
	}
}

function readGrade(value: string | undefined): VinylGrade | undefined {
	const grades = Object.keys(GRADE_OPTIONS) as VinylGrade[]

	return grades.find((grade) => GRADE_OPTIONS[grade] === value)
}

/** One copy of the collection as a record of the app. The year is that of the pressing, because the list has no other one. */
export function readCopy(copy: CopyJson): VinylRecord {
	const { basic_information: info } = copy

	const { note, ...discs } = readFormats(info.formats)

	const field = (id: number) =>
		copy.notes?.find(({ field_id }) => field_id === id)?.value || undefined

	return {
		id: String(copy.instance_id),
		releaseId: String(copy.id),
		albumId: albumId(copy.id, info.master_id),
		folderId: copy.folder_id === NO_FOLDER_ID ? undefined : String(copy.folder_id),
		createdAt: new Date(copy.date_added).toISOString(),
		title: readTitle(info.title),
		...readCredit(info.artists),
		...readLabel(info.labels),
		...discs,
		...splitNote({ note }),
		releasedOn: info.year ? String(info.year) : undefined,
		genres: [...(info.styles ?? []), ...(info.genres ?? [])],
		cover: info.cover_image
			? { url: info.cover_image, thumbnail: info.thumb || info.cover_image }
			: undefined,
		rating: copy.rating,
		mediaCondition: readGrade(field(FIELD_IDS.mediaCondition)),
		sleeveCondition: readGrade(field(FIELD_IDS.sleeveCondition)),
		notes: field(FIELD_IDS.notes),
	}
}

/** One pressing, as a search gives it. */
export type ResultJson = {
	id: number
	/** The album of a pressing, or `0` for a pressing that has none. */
	master_id?: number
	/** The artist and the title, with ` - ` between them. */
	title: string
	year?: string
	country?: string
	label?: string[]
	catno?: string
	thumb?: string
	cover_image?: string
	formats?: FormatJson[]
	/** How many people have it in their collection. */
	community?: { have: number }
}

function compareOwners(one: ResultJson, other: ResultJson): number {
	return (other.community?.have ?? 0) - (one.community?.have ?? 0)
}

/** The results that most people have first. The first results of Discogs are often records with few owners. */
export function byOwners(results: readonly ResultJson[]): ResultJson[] {
	return results.toSorted(compareOwners)
}

/** The words of a text, without accents and signs, so that `beyonce` finds `Beyoncé`. */
export function searchWords(text: string): string[] {
	return foldText(text)
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean)
}

/** How many of `words` start a word of the artist, the title, or the catalog number of a result. */
function countNamed({ title, catno = '' }: ResultJson, words: readonly string[]): number {
	const own = searchWords(`${title} ${catno}`)

	return words.filter((word) => own.some((one) => one.startsWith(word))).length
}

type ScoredResult = { result: ResultJson; named: number }

/** Count the matches once for both the decision to search again and the order of the results. */
export function scoredResults(
	results: readonly ResultJson[],
	words: readonly string[],
): ScoredResult[] {
	return results.map((result) => ({ result, named: countNamed(result, words) }))
}

/**
 * The results that name the most search words first, and of those, the ones
 * that most people have. Discogs also finds a word in the tracks, the credits,
 * and the notes, so a popular album can match with another title and artist.
 */
export function byRelevance(results: readonly ScoredResult[]): ResultJson[] {
	return results
		.toSorted((one, other) => other.named - one.named || compareOwners(one.result, other.result))
		.map(({ result }) => result)
}

/** The part of an id that tells a pressing with no album from an album. */
const SINGLE = 'r'

/** The id of the album of a pressing. A pressing with no album is an album of its own. */
export function albumId(releaseId: number, masterId: number | undefined): string {
	return masterId ? String(masterId) : `${SINGLE}${releaseId}`
}

/** The id of the pressing that is an album of its own, or `undefined` for the id of an album. */
export function singleId(album: string): string | undefined {
	return album.startsWith(SINGLE) ? album.slice(SINGLE.length) : undefined
}

/** The artist and the title of a result. The names of two artists have a comma between them, each with its own number. */
function splitTitle(text: string) {
	const at = text.indexOf(' - ')

	const artist = text
		.slice(0, Math.max(at, 0))
		.replace(/\s\(\d+\)(?=$|,|\s)/g, '')
		.replaceAll('*', '')

	return { artist, title: readTitle(at === -1 ? text : text.slice(at + 3)) }
}

/** One pressing of an album, as a search gives it. */
export function readPressing(result: ResultJson): Pressing {
	const { format, note } = readFormats(result.formats ?? [])

	return {
		id: String(result.id),
		releasedOn: result.year || undefined,
		country: result.country || undefined,
		...readLabel(result.label?.[0] ? [{ name: result.label[0], catno: result.catno }] : []),
		format,
		note,
	}
}

/** The cover of a result. Discogs gives a blank picture of its own for none. */
function readResultCover({ cover_image, thumb }: ResultJson) {
	if (!cover_image || !thumb) return undefined

	return { url: cover_image, thumbnail: thumb }
}

/** The albums of a search, each one once, with the pressings that the search found. */
export function readAlbums(results: readonly ResultJson[]): Album[] {
	const albums = new Map<string, Album>()

	for (const result of results) {
		const id = albumId(result.id, result.master_id)

		let album = albums.get(id)

		if (!album) {
			album = { id, ...splitTitle(result.title), pressings: [] }

			albums.set(id, album)
		}

		const year = Math.min(album.year ?? Infinity, Number(result.year) || Infinity)

		album.year = Number.isFinite(year) ? year : undefined
		album.cover ??= readResultCover(result)
		album.pressings.push(readPressing(result))
	}

	return [...albums.values()]
}

type TrackJson = {
	position: string
	/** `track`, `heading`, or `index` for a work whose parts are in `sub_tracks`. */
	type_: string
	title: string
	duration: string
	sub_tracks?: TrackJson[]
}

/** The seconds of a length such as `3:57` or `1:02:10`, or `undefined` for none. */
function readSeconds(length: string): number | undefined {
	const seconds = length.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)

	return seconds > 0 ? seconds : undefined
}

/** The tracks of a release or an album. A heading is no track. */
export function readTracks(tracks: readonly TrackJson[] = []): Track[] {
	return tracks.flatMap(({ position, type_, title, duration, sub_tracks }) => {
		if (type_ === 'heading') return []

		if (type_ === 'index' && !position && sub_tracks) return readTracks(sub_tracks)

		return { position, title: readTitle(title), seconds: readSeconds(duration) }
	})
}

type ImageJson = { type: string; uri: string; uri150: string }

/** One release, as Discogs gives it with its tracks. */
export type ReleaseJson = {
	id: number
	master_id?: number
	title: string
	artists: CreditJson[]
	labels: LabelJson[]
	formats: FormatJson[]
	country?: string
	/** The day, with `00` for a month or a day that is not known. */
	released?: string
	genres?: string[]
	styles?: string[]
	images?: ImageJson[]
	tracklist?: TrackJson[]
}

/** One pressing with its tracks and its cover. */
export function readRelease(release: ReleaseJson): Release {
	const { artist, artists } = readCredit(release.artists)

	const image = release.images?.find(({ type }) => type === 'primary') ?? release.images?.[0]

	return {
		id: String(release.id),
		albumId: albumId(release.id, release.master_id),
		title: readTitle(release.title),
		artist,
		artists,
		...readLabel(release.labels),
		...readFormats(release.formats),
		country: release.country || undefined,
		releasedOn: release.released?.replaceAll('-00', '') || undefined,
		genres: [...(release.styles ?? []), ...(release.genres ?? [])],
		tracks: readTracks(release.tracklist),
		cover: image && { url: image.uri, thumbnail: image.uri150 },
	}
}
