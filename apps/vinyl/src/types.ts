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

/** The albums of a search, and whether the catalog holds more pressings than it gave. */
export type AlbumSearch = {
	albums: Album[]
	/** Whether more pressings match, so the pressings of an album are not all here. */
	partial: boolean
}

/** One track of a record, with the position that the label prints, such as `A1`. */
export type Track = {
	position: string
	title: string
	seconds?: number
}

/** The picture of a cover in the Cover Art Archive: that of a release, or that of its album. */
export type CatalogCover = { kind: 'release' | 'release-group'; id: string }

/** One pressing with everything that the catalog tells about it. */
export type Release = Pressing & {
	title: string
	artist: string
	/** The artist as a list sorts it, such as `Simone, Nina`. */
	artistSort?: string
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
