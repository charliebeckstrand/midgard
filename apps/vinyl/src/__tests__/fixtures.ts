import type { Album, FullRecord, Pressing, Release, VinylFolder, VinylSnapshot } from '../types'

/** One pressing of `In Rainbows`, with the fields that a case needs. */
export function makePressing(pressing: Partial<Pressing> = {}): Pressing {
	return {
		id: 'united',
		releasedOn: '2008-01-01',
		country: 'US',
		label: 'TBD Records',
		catalogNumber: 'TBD0001',
		format: '12-inch',
		note: 'united pressing',
		...pressing,
	}
}

/** The album `In Rainbows`, with one pressing by default. */
export function makeAlbum(album: Partial<Album> = {}): Album {
	return {
		id: 'in-rainbows',
		title: 'In Rainbows',
		artist: 'Radiohead',
		year: 2007,
		pressings: [makePressing()],
		...album,
	}
}

/** A pressing of `In Rainbows` with two tracks. */
export function makeRelease(release: Partial<Release> = {}): Release {
	return {
		...makePressing(),
		title: 'In Rainbows',
		artist: 'Radiohead',
		artistSort: 'Radiohead',
		artists: [{ id: 'radiohead', name: 'Radiohead' }],
		year: 2007,
		discs: 1,
		genres: ['alternative rock', 'art rock'],
		tracks: [
			{ position: 'A1', title: '15 Step', seconds: 237 },
			{ position: 'A2', title: 'Bodysnatchers' },
		],
		albumId: 'in-rainbows',
		...release,
	}
}

/** A stored record of `In Rainbows` with one track, and with the fields that a case needs. */
export function makeRecord(record: Partial<FullRecord> = {}): FullRecord {
	return {
		id: 'r1',
		createdAt: '2026-12-27T20:00:00.000Z',
		title: 'In Rainbows',
		artist: 'Radiohead',
		artists: [{ id: 'radiohead', name: 'Radiohead' }],
		genres: ['alternative rock'],
		releaseId: 'united',
		releaseGroupId: 'in-rainbows',
		rating: 0,
		photos: [],
		tracks: [{ position: 'A1', title: '15 Step', seconds: 237 }],
		...record,
	}
}

/** The folders of a user, with their ids. */
export const FOLDERS: VinylFolder[] = [
	{ id: 'living', name: 'Living room' },
	{ id: 'office', name: 'Office' },
]

/** A snapshot of three records, with the fields that a case needs. */
export function makeSnapshot(snapshot: Partial<VinylSnapshot> = {}): VinylSnapshot {
	return { id: 's1', createdAt: '2026-12-27T20:00:00.000Z', recordCount: 3, ...snapshot }
}

/** A release as MusicBrainz writes it, with the fields that a case needs. */
export function makeCatalogRelease(release: Record<string, unknown> = {}) {
	return {
		id: 'united',
		title: 'In Rainbows',
		date: '2008-01-01',
		country: 'US',
		barcode: '880882162313',
		disambiguation: 'united pressing',
		'artist-credit': [{ name: 'Radiohead', artist: { id: 'radiohead', 'sort-name': 'Radiohead' } }],
		'label-info': [{ 'catalog-number': 'TBD0001', label: { name: 'TBD Records' } }],
		media: [{ format: '12" Vinyl' }],
		'release-group': { id: 'in-rainbows', title: 'In Rainbows', 'primary-type': 'Album' },
		...release,
	}
}
