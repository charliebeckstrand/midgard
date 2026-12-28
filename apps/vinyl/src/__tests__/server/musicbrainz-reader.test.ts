import { describe, expect, it } from 'vitest'
import {
	readAlbumFacts,
	readAlbumTracks,
	readAlbums,
	readLinkedReleases,
	readRelease,
	readReleases,
} from '../../server/musicbrainz-reader'
import { makeCatalogRelease } from '../fixtures'

/** The first pressing of a search answer with one release. */
function readPressing(release: Record<string, unknown>) {
	return readAlbums({ releases: [makeCatalogRelease(release)] })[0]?.pressings[0]
}

describe('readAlbums', () => {
	it('reads an album with its pressings and the year of the first one', () => {
		const albums = readAlbums({
			releases: [
				makeCatalogRelease(),
				makeCatalogRelease({ id: 'xl', date: '2007-12', country: 'GB', disambiguation: '' }),
			],
		})

		expect(albums).toEqual([
			{
				id: 'in-rainbows',
				title: 'In Rainbows',
				artist: 'Radiohead',
				year: 2007,
				pressings: [
					{
						id: 'united',
						releasedOn: '2008-01-01',
						country: 'US',
						label: 'TBD Records',
						catalogNumber: 'TBD0001',
						format: '12-inch',
						note: 'united pressing',
					},
					expect.objectContaining({ id: 'xl', releasedOn: '2007-12', note: undefined }),
				],
			},
		])
	})

	it('puts the studio albums first, then the album with the most pressings', () => {
		const release = (id: string, group: Record<string, unknown>) =>
			makeCatalogRelease({ 'release-group': { id, title: id, ...group } })

		const albums = readAlbums({
			releases: [
				release('single', { 'primary-type': 'Single' }),
				release('single', { 'primary-type': 'Single' }),
				release('single', { 'primary-type': 'Single' }),
				release('live', { 'primary-type': 'Album', 'secondary-types': ['Live'] }),
				release('small', { 'primary-type': 'Album' }),
				release('large', { 'primary-type': 'Album' }),
				release('large', { 'primary-type': 'Album' }),
			],
		})

		expect(albums.map((album) => album.id)).toEqual(['large', 'small', 'single', 'live'])
	})

	it('joins the names of the artists as the sleeve does', () => {
		const [album] = readAlbums({
			releases: [
				makeCatalogRelease({
					'artist-credit': [{ name: 'Simon', joinphrase: ' & ' }, { name: 'Garfunkel' }],
				}),
			],
		})

		expect(album?.artist).toBe('Simon & Garfunkel')
	})

	it.each([
		['no vinyl disc', { media: [{ format: 'CD' }] }],
		['no id', { id: undefined }],
		['no artist', { 'artist-credit': [] }],
		['no album', { 'release-group': null }],
	])('leaves out a release with %s', (_case, release) => {
		expect(readAlbums({ releases: [makeCatalogRelease(release)] })).toEqual([])
	})

	it.each([null, 'busy', {}, { releases: 'none' }])('reads no album from %j', (body) => {
		expect(readAlbums(body)).toEqual([])
	})

	it('leaves out a field that the catalog marks as absent or that has no date', () => {
		expect(
			readPressing({
				date: '????-05',
				'label-info': [{ 'catalog-number': '[none]', label: { name: '[no label]' } }],
				media: [{ format: 'Vinyl' }],
			}),
		).toEqual({ id: 'united', country: 'US', note: 'united pressing' })
	})

	it('takes the number of the spine, and not the one that repeats the barcode', () => {
		expect(
			readPressing({
				'label-info': [
					{ 'catalog-number': '88088 21623-1', label: { name: 'Distributor' } },
					{ 'catalog-number': 'TBD0001', label: { name: 'TBD Records' } },
				],
			}),
		).toMatchObject({ label: 'TBD Records', catalogNumber: 'TBD0001' })
	})

	it('takes the number of the pressing, and not that of the album which it continues', () => {
		const label = { name: 'Season of Mist' }

		expect(
			readPressing({
				'label-info': [
					{ 'catalog-number': 'SOM 572LP', label },
					{ 'catalog-number': 'SOM 572LPES', label },
				],
			}),
		).toMatchObject({ catalogNumber: 'SOM 572LPES' })
	})
})

describe('readRelease', () => {
	const full = makeCatalogRelease({
		media: [
			{ format: '12" Vinyl', tracks: [{ number: 'A1', title: '15 Step', length: 237_293 }] },
			{ format: 'CD', tracks: [{ number: '1', title: 'Bonus' }] },
			{ format: '12" Vinyl', tracks: [{ number: 'C1', title: 'Nude', length: null }] },
		],
		'release-group': {
			id: 'in-rainbows',
			title: 'In Rainbows',
			'first-release-date': '2007-10-10',
			genres: [
				{ name: 'art rock', count: 5 },
				{ name: 'rock', count: 8 },
			],
		},
		genres: [{ name: 'art rock', count: 1 }],
		'cover-art-archive': { front: true },
	})

	it('reads the tracks of the vinyl discs, the genres by votes, and the first year', () => {
		expect(readRelease(full)).toEqual({
			hasCover: true,
			release: expect.objectContaining({
				id: 'united',
				albumId: 'in-rainbows',
				artistSort: 'Radiohead',
				artists: [{ id: 'radiohead', name: 'Radiohead' }],
				year: 2007,
				barcode: '880882162313',
				discs: 2,
				genres: ['rock', 'art rock'],
				tracks: [
					{ position: 'A1', title: '15 Step', seconds: 237 },
					{ position: 'C1', title: 'Nude', seconds: undefined },
				],
			}),
		})
	})

	it('gives each artist of the credit that has an id', () => {
		const credit = [
			{ name: 'Simon', joinphrase: ' & ', artist: { id: 'simon' } },
			{ name: 'Garfunkel', artist: { id: 'garfunkel' } },
			{ name: 'Someone' },
		]

		expect(readRelease(makeCatalogRelease({ 'artist-credit': credit }))?.release.artists).toEqual([
			{ id: 'simon', name: 'Simon' },
			{ id: 'garfunkel', name: 'Garfunkel' },
		])
	})

	it('numbers a track that has no position', () => {
		const media = [
			{ format: '12" Vinyl', tracks: [{ number: 'A1', title: 'One' }, { title: 'Two' }] },
		]

		expect(
			readRelease(makeCatalogRelease({ media }))?.release.tracks.map(({ position }) => position),
		).toEqual(['A1', '2'])
	})

	it('tells that the archive has no cover', () => {
		expect(readRelease({ ...full, 'cover-art-archive': { front: false } })?.hasCover).toBe(false)
	})

	it.each([null, makeCatalogRelease({ media: [{ format: 'CD' }] })])(
		'reads no release that is not a vinyl record',
		(body) => {
			expect(readRelease(body)).toBeUndefined()
		},
	)
})

describe('readAlbumFacts', () => {
	it('leaves out an album with no id, no title, or no artist, and a tag that is no genre', () => {
		const album = {
			id: 'aja',
			title: 'Aja',
			'artist-credit': [{ name: 'Steely Dan', artist: { id: 'dan', 'sort-name': 'Steely Dan' } }],
			tags: [
				{ name: 'jazz rock', count: 2 },
				{ name: 'dad rock', count: 8 },
			],
		}

		const body = {
			'release-groups': [album, { ...album, id: '' }, { ...album, 'artist-credit': [] }],
		}

		expect(readAlbumFacts(body, ['jazz rock'])).toEqual([
			{
				id: 'aja',
				title: 'Aja',
				artist: 'Steely Dan',
				artistSort: 'Steely Dan',
				artists: [{ id: 'dan', name: 'Steely Dan' }],
				year: undefined,
				genres: ['jazz rock'],
			},
		])
	})
})

describe('readLinkedReleases', () => {
	const link = (number: number, ...ids: string[]) => ({
		resource: `https://www.discogs.com/release/${number}`,
		relations: ids.map((id) => ({ release: { id } })),
	})

	it('gives the first release of each number', () => {
		expect(
			readLinkedReleases({ urls: [link(7, 'united', 'xl'), link(8), link(9, 'aja')] }),
		).toEqual({ 7: 'united', 9: 'aja' })
	})

	it('reads the answer for one link, which is no list, and for none', () => {
		expect(readLinkedReleases(link(7, 'united'))).toEqual({ 7: 'united' })

		expect(readLinkedReleases(null)).toEqual({})
	})
})

it('leaves a release that is not on vinyl out of the releases of an answer', () => {
	const releases = [
		makeCatalogRelease(),
		makeCatalogRelease({ id: 'cd', media: [{ format: 'CD' }] }),
	]

	expect(readReleases({ releases }).map(({ id }) => id)).toEqual(['united'])
})

describe('readAlbumTracks', () => {
	const official = { status: 'Official' }

	/** A release whose one track has the name of the release. */
	const release = (title: string, format: string, fields: Record<string, unknown> = {}) =>
		makeCatalogRelease({
			...official,
			media: [{ format, tracks: [{ number: 'A1', title }] }],
			...fields,
		})

	const readTitles = (releases: unknown[]) =>
		readAlbumTracks({ releases }).map(({ title }) => title)

	it.each([
		['a vinyl release over an earlier CD', release('CD', 'CD', { date: '1977' }), 'Vinyl'],
		['a release with tracks', release('Empty', 'Vinyl', { date: '1977', media: [] }), 'Vinyl'],
		[
			'an official release',
			release('Promo', 'Vinyl', { date: '1977', status: 'Promotion' }),
			'Vinyl',
		],
		['the earliest release', release('First', 'Vinyl', { date: '1977' }), 'First'],
		['a release with a date', release('Undated', 'Vinyl', { date: undefined }), 'Vinyl'],
	])('takes the tracks of %s', (_, other, title) => {
		const vinyl = release('Vinyl', '12" Vinyl', { date: '2008' })

		expect(readTitles([other, vinyl])).toEqual([title])

		expect(readTitles([vinyl, other])).toEqual([title])
	})

	it('takes the tracks of a digital release when no vinyl one is in the catalog', () => {
		expect(readTitles([release('Digital', 'Digital Media')])).toEqual(['Digital'])
	})

	it('gives each track once for a CD with a DVD of the same tracks', () => {
		const disc = (format: string, length: number) => ({
			format,
			tracks: [{ number: '1', title: 'Dreams', length }],
		})

		const set = release('Set', 'CD', { media: [disc('CD', 257_000), disc('DVD', 301_000)] })

		expect(readAlbumTracks({ releases: [set] })).toEqual([
			{ position: '1', title: 'Dreams', seconds: 257 },
		])
	})

	it('gives none for an album whose releases list no tracks, and for no album', () => {
		expect(readAlbumTracks({ releases: [makeCatalogRelease()] })).toEqual([])

		expect(readAlbumTracks(null)).toEqual([])
	})
})
