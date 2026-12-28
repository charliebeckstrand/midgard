import type { components } from 'shared/mimir'

/** The shapes that Mimir, in asgard, sends and takes (`shared/mimir`). */
type Schemas = components['schemas']

/** A record of the collection, as the list gives it: with no tracks. */
export type VinylRecord = Schemas['VinylRecordSummary']

/** A record of the collection with its tracks. */
export type FullRecord = Schemas['VinylRecord']

/** The tracks that the collection keeps for one record, with the id of the record. */
export type SavedTracks = Schemas['VinylRecordTracks']

/** How others reach the collection of the user: the id in its link, and whether the link shows it. */
export type Sharing = Schemas['VinylCollection']

/** A record of a shared collection, as anyone with the link reads it. It has no field that the owner keeps private. */
export type SharedRecord = Schemas['PublicVinylRecordSummary']

/** A record before Mimir gives it an identity. */
export type RecordDraft = Schemas['NewVinylRecord']

/** The fields of a record that a save writes. The other fields of the record stay as they are. */
export type RecordChange = Partial<Schemas['VinylRecordDraft']>

/** A record that an import adds, with the time when the user first added it to a collection. */
export type ImportedRecord = Schemas['ImportedVinylRecord']

/** A folder of the collection. A record is in one folder or in none. */
export type VinylFolder = Schemas['VinylFolder']

/** A folder before Mimir gives it an identity, and the records that move into it. */
export type FolderDraft = Schemas['NewVinylFolder']

/** A copy of the records and the folders at one time, as the list gives it: its time and how many records it has. */
export type VinylSnapshot = Schemas['VinylSnapshot']

/** The condition of a record or of its sleeve. */
export type VinylGrade = Schemas['VinylGrade']

/** An artist of a record, with the id of MusicBrainz. */
export type RecordArtist = Schemas['VinylArtist']

/** The cover of a record: a picture of the archive, or a photo of the user. */
export type RecordCover = Schemas['VinylCover']

/** The size of a record. A record with no size in the catalog has none. */
export type VinylFormat = '12-inch' | '10-inch' | '7-inch'

/** One pressing of an album, as a search of the catalog gives it. */
export type Pressing = {
	/** The id of the release in MusicBrainz. */
	id: string
	/** The day of the release, as `1977`, `1977-02`, or `1977-02-04`. */
	releasedOn?: string
	/** The country code of MusicBrainz, such as `US`, or `XE` for Europe. */
	country?: string
	label?: string
	catalogNumber?: string
	format?: VinylFormat
	/** What tells the pressing from the others, such as `united pressing`. */
	note?: string
}

/** An album of the catalog, with the pressings that match the search. */
export type Album = {
	/** The id of the release group in MusicBrainz. */
	id: string
	title: string
	artist: string
	/** The year of the first of its pressings here, if one has a date. */
	year?: number
	pressings: Pressing[]
}

/** One track of a record, with the position that the label prints, such as `A1`. */
export type Track = {
	position: string
	title: string
	seconds?: number
}

/** What a file tells of a record, so that the catalog can find it. An id is the exact pressing, and a name is only the album. */
export type MatchQuery = Pick<RecordDraft, 'title' | 'artist' | 'releaseId' | 'discogsId'>

/** What the catalog tells of a record of a file: the fields of its pressing, or only those of its album. */
export type CatalogMatch = Partial<RecordDraft>

/** The picture of a cover in the Cover Art Archive: that of a release, or that of its album. */
export type CatalogCover = { kind: 'release' | 'release-group'; id: string }

/** One pressing with everything that the catalog tells about it. */
export type Release = Pressing & {
	title: string
	artist: string
	/** The artist as a list sorts it, such as `Simone, Nina`. */
	artistSort?: string
	/** The artists that `artist` names, in its order. */
	artists: RecordArtist[]
	/** The year of the first release of the album. */
	year?: number
	barcode?: string
	discs: number
	genres: string[]
	tracks: Track[]
	albumId: string
	/** The cover to show, or none when the archive has no picture. */
	cover?: CatalogCover
}
