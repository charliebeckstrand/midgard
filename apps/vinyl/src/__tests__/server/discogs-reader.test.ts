import { describe, expect, it } from 'vitest'
import type { CopyJson, ReleaseJson, ResultJson } from '../../server/discogs-reader'
import {
	byRelevance,
	readAlbums,
	readCopy,
	readCredit,
	readPressing,
	readRelease,
	readTracks,
	scoredResults,
	searchWords,
} from '../../server/discogs-reader'

const COPY: CopyJson = {
	id: 100,
	instance_id: 7,
	folder_id: 1,
	date_added: '2026-12-24T23:16:44-08:00',
	rating: 0,
	basic_information: {
		master_id: 50,
		title: 'Night  Drive ',
		year: 2026,
		thumb: 'https://i.discogs.com/small.jpeg',
		cover_image: 'https://i.discogs.com/large.jpeg',
		artists: [{ id: 3, name: 'Harbor (2)' }],
		labels: [{ name: 'Tidal (4)', catno: 'none' }],
		formats: [
			{ name: 'Vinyl', qty: '2', text: 'Red Marble', descriptions: ['LP', 'Album'] },
			{ name: 'All Media', qty: '1', text: 'Gatefold' },
		],
		genres: ['Rock'],
		styles: ['Indie Rock'],
	},
}

describe('readCopy', () => {
	it('reads the release, the discs, and the color', () => {
		expect(readCopy(COPY)).toMatchObject({
			id: '7',
			releaseId: '100',
			albumId: '50',
			createdAt: '2026-12-25T07:16:44.000Z',
			title: 'Night Drive',
			artist: 'Harbor',
			label: 'Tidal',
			format: '12-inch',
			discs: 2,
			color: 'Red Marble, Gatefold',
			releasedOn: '2026',
			genres: ['Indie Rock', 'Rock'],
		})
	})

	it('leaves out what the copy does not have', () => {
		const { folderId, rating, catalogNumber, notes } = readCopy(COPY)

		expect([folderId, rating, catalogNumber, notes]).toEqual([undefined, 0, undefined, undefined])
	})

	it('reads the folder, the rating, and the fields', () => {
		const copy = {
			...COPY,
			folder_id: 9,
			rating: 4,
			notes: [
				{ field_id: 1, value: 'Near Mint (NM or M-)' },
				{ field_id: 2, value: 'No Cover' },
				{ field_id: 3, value: 'A gift' },
			],
		}

		expect(readCopy(copy)).toMatchObject({
			folderId: '9',
			rating: 4,
			mediaCondition: 'NM',
			sleeveCondition: undefined,
			notes: 'A gift',
		})
	})
})

describe('readCredit', () => {
	it('joins the names as the sleeve has them', () => {
		const credit = readCredit([
			{ id: 1, name: 'Queen', join: '&' },
			{ id: 2, name: 'Bowie (3)', anv: 'David Bowie', join: ',' },
			{ id: 4, name: 'Friends' },
		])

		expect(credit.artist).toBe('Queen & David Bowie, Friends')

		expect(credit.artists[1]).toEqual({ id: '2', name: 'David Bowie' })
	})
})

describe('readTracks', () => {
	it('leaves out headings, opens a work, and reads the lengths', () => {
		const tracks = readTracks([
			{ position: '', type_: 'heading', title: 'Side A', duration: '' },
			{ position: 'A1', type_: 'track', title: 'One', duration: '3:57' },
			{
				position: '',
				type_: 'index',
				title: 'Suite',
				duration: '',
				sub_tracks: [{ position: 'A2', type_: 'track', title: 'Two', duration: '' }],
			},
		])

		expect(tracks).toEqual([
			{ position: 'A1', title: 'One', seconds: 237 },
			{ position: 'A2', title: 'Two', seconds: undefined },
		])
	})
})

describe('readRelease', () => {
	const RELEASE: ReleaseJson = {
		id: 100,
		master_id: 0,
		title: 'Night Drive',
		artists: [{ id: 3, name: 'Harbor' }],
		labels: [],
		formats: [{ name: 'Vinyl', qty: '1', descriptions: ['7"'] }],
		released: '1977-02-00',
		images: [
			{ type: 'secondary', uri: 'back', uri150: 'back-150' },
			{ type: 'primary', uri: 'front', uri150: 'front-150' },
		],
	}

	it('makes a release with no album an album of its own', () => {
		expect(readRelease(RELEASE).albumId).toBe('r100')
	})

	it('reads the day as far as it is known, the size, and the front cover', () => {
		expect(readRelease(RELEASE)).toMatchObject({
			releasedOn: '1977-02',
			format: '7-inch',
			cover: { url: 'front', thumbnail: 'front-150' },
		})
	})
})

const RESULTS: ResultJson[] = [
	{ id: 1, master_id: 10, title: 'Other - Popular', year: '1999', community: { have: 900 } },
	{ id: 2, master_id: 20, title: 'Chevelle (2) - Point', year: '2022', community: { have: 5 } },
	{ id: 3, master_id: 20, title: 'Chevelle (2) - Point', year: '1999', community: { have: 50 } },
]

describe('readAlbums', () => {
	it('puts the pressings of an album together, with the first year', () => {
		const albums = readAlbums(RESULTS)

		expect(albums.map(({ id, pressings }) => [id, pressings.length])).toEqual([
			['10', 1],
			['20', 2],
		])

		expect(albums[1]).toMatchObject({ artist: 'Chevelle', title: 'Point', year: 1999 })
	})

	it('keeps the first title, the first available cover and the order of the pressings', () => {
		const albums = readAlbums([
			{ id: 3, master_id: 10, title: 'Radiohead - Kid A' },
			{ id: 2, title: 'Muse - Drones' },
			{
				id: 1,
				master_id: 10,
				title: 'Radiohead - Kid A (Reissue)',
				cover_image: 'front',
				thumb: 'small',
			},
			{
				id: 4,
				master_id: 10,
				title: 'Radiohead - Kid A Deluxe',
				cover_image: 'other',
				thumb: 'second',
			},
		])

		expect(albums).toMatchObject([
			{
				id: '10',
				title: 'Kid A',
				cover: { url: 'front', thumbnail: 'small' },
				pressings: [
					{ id: '3', cover: undefined },
					{ id: '1', cover: { url: 'front', thumbnail: 'small' } },
					{ id: '4', cover: { url: 'other', thumbnail: 'second' } },
				],
			},
			{ id: 'r2', pressings: [{ id: '2' }] },
		])
	})
})

describe('readPressing', () => {
	it('gives the words of the edition once, and the number of owners', () => {
		expect(
			readPressing({
				id: 1,
				title: 'Radiohead - Kid A',
				formats: [
					{ name: 'Vinyl', descriptions: ['LP', 'Reissue'] },
					{ name: 'Vinyl', descriptions: ['LP', 'Promo'] },
				],
				community: { have: 12 },
			}),
		).toMatchObject({ edition: ['LP', 'Reissue', 'Promo'], owners: 12 })
	})
})

describe('byRelevance', () => {
	it('puts a result that names the words before a popular one, then the one with more owners', () => {
		expect(byRelevance(scoredResults(RESULTS, ['chev'])).map(({ id }) => id)).toEqual([3, 2, 1])
	})
})

describe('searchWords', () => {
	it('drops accents and signs', () => {
		expect(searchWords("Beyoncé: 'Déjà Vu'")).toEqual(['beyonce', 'deja', 'vu'])
	})
})
