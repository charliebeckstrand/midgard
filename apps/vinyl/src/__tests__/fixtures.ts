import type { Album, Pressing, RecordCover, Release, VinylFolder, VinylRecord } from '../types'

/** The cover of the release `id`, with addresses that name it. */
export function makeCover(id: string): RecordCover {
	return {
		url: `https://i.discogs.com/${id}-600.jpg`,
		thumbnail: `https://i.discogs.com/${id}-150.jpg`,
	}
}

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
		artists: [{ id: 'radiohead', name: 'Radiohead' }],
		discs: 1,
		genres: ['Alternative Rock', 'Art Rock'],
		tracks: [
			{ position: 'A1', title: '15 Step', seconds: 237 },
			{ position: 'A2', title: 'Bodysnatchers' },
		],
		albumId: 'in-rainbows',
		...release,
	}
}

/** A record of `In Rainbows`, with the fields that a case needs. */
export function makeRecord(record: Partial<VinylRecord> = {}): VinylRecord {
	return {
		id: 'r1',
		createdAt: '2026-12-27T20:00:00.000Z',
		title: 'In Rainbows',
		artist: 'Radiohead',
		artists: [{ id: 'radiohead', name: 'Radiohead' }],
		genres: ['Alternative Rock'],
		releaseId: 'united',
		albumId: 'in-rainbows',
		rating: 0,
		discs: 1,
		cover: makeCover('united'),
		...record,
	}
}

/** The folders of a user, with their ids. */
export const FOLDERS: VinylFolder[] = [
	{ id: 'living', name: 'Living room' },
	{ id: 'office', name: 'Office' },
]

/** Drops what `inProcess` keeps, so that a case starts as a new process does. */
export function clearProcess(): void {
	Reflect.deleteProperty(globalThis, Symbol.for('vinyl.process'))
}
