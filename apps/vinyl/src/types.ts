/** The condition of a record or of its sleeve, on the Goldmine scale. */
export type VinylGrade = 'M' | 'NM' | 'VG+' | 'VG' | 'G+' | 'G' | 'F' | 'P'

/** The size of a record. A record with no size in the catalog has none. */
export type VinylFormat = '12-inch' | '10-inch' | '7-inch'

/** An artist of a record, with the id of Discogs. */
export type RecordArtist = { id: string; name: string }

/** The addresses of the picture of a cover: the large one, of 600 px at most, and one of 150 px. */
export type RecordCover = { url: string; thumbnail: string }

/** One copy in the collection. */
export type VinylRecord = {
	/** The id of the copy. A user can have two copies of one release. */
	id: string
	/** The id of the release, which is the exact pressing. */
	releaseId: string
	/** The id of the album (see {@link Album}). */
	albumId: string
	/** The folder of the record, or `undefined` for none. */
	folderId?: string
	/** The time when the user added the record. */
	createdAt: string
	title: string
	artist: string
	/** The artists that `artist` names, in its order. */
	artists: RecordArtist[]
	/** The day of the release, as `1977`, `1977-02`, or `1977-02-04`. */
	releasedOn?: string
	/**
	 * The year when the album came out first. It is `null` when Discogs has none, and
	 * `undefined` until the server reads it.
	 */
	albumYear?: number | null
	country?: string
	label?: string
	catalogNumber?: string
	format?: VinylFormat
	discs: number
	/** The note of the pressing when it names a color of the vinyl. */
	color?: string
	/** The note of the pressing when it names no color. */
	pressing?: string
	genres: string[]
	cover?: RecordCover
	/** The stars, from 1 to 5, or 0 for none. Discogs keeps them for the release, so two copies have the same ones. */
	rating: number
	mediaCondition?: VinylGrade
	sleeveCondition?: VinylGrade
	notes?: string
}

/** What names one copy to Discogs. */
export type RecordRef = Pick<VinylRecord, 'id' | 'releaseId' | 'folderId'>

/**
 * The fields of a record that a save writes. The other fields stay as they are.
 * A rating of 0 and an empty note clear the field. Discogs has no way to clear a condition.
 */
export type RecordChange = Partial<
	Pick<VinylRecord, 'rating' | 'mediaCondition' | 'sleeveCondition' | 'notes'>
>

/** A folder of the collection. A record is in one folder or in none. */
export type VinylFolder = { id: string; name: string }

/** One pressing of an album, as a search of the catalog gives it. */
export type Pressing = {
	/** The id of the release in Discogs. */
	id: string
	/** The day of the release, as `1977`, `1977-02`, or `1977-02-04`. */
	releasedOn?: string
	/** The country in the words of Discogs, such as `US`, `UK`, or `Germany`. */
	country?: string
	label?: string
	catalogNumber?: string
	format?: VinylFormat
	/** What tells the pressing from the others, such as `Red Translucent`. */
	note?: string
	/** The words of Discogs about the edition, such as `Reissue` or `Promo`. */
	edition?: string[]
	/** How many people of Discogs have it in their collection. */
	owners?: number
	/** The cover of this pressing, or `undefined` when Discogs has no picture of it. */
	cover?: RecordCover
}

/** An album of the catalog, with the pressings that match the search. */
export type Album = {
	/** The id of the master release in Discogs. A release with none is an album of its own, and its id starts with `r`. */
	id: string
	title: string
	artist: string
	/** The year of the first of its pressings here, if one has a date. */
	year?: number
	cover?: RecordCover
	pressings: Pressing[]
}

/** One track of a record, with the position that the label prints, such as `A1`. */
export type Track = {
	position: string
	title: string
	seconds?: number
}

/** One pressing with everything that the catalog tells about it. */
export type Release = Pressing & {
	title: string
	artist: string
	/** The artists that `artist` names, in its order. */
	artists: RecordArtist[]
	discs: number
	genres: string[]
	tracks: Track[]
	albumId: string
}
