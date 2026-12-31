import { expect, it, vi } from 'vitest'
import { artistName, recordsBy, splitCredit } from '../../utilities/artist-credit'
import { makeRecord } from '../fixtures'

const queen = { id: 'queen', name: 'Queen' }

const bowie = { id: 'bowie', name: 'David Bowie' }

it('splits a credit at the names of its artists', () => {
	expect(splitCredit('Queen & David Bowie', [queen, bowie])).toEqual([
		{ at: 0, text: 'Queen', artist: queen },
		{ at: 5, text: ' & ' },
		{ at: 8, text: 'David Bowie', artist: bowie },
	])

	expect(splitCredit('The Queen (live)', [queen])).toEqual([
		{ at: 0, text: 'The ' },
		{ at: 4, text: 'Queen', artist: queen },
		{ at: 9, text: ' (live)' },
	])
})

it('finds each artist in a credit of another order', () => {
	expect(splitCredit('David Bowie & Queen', [queen, bowie]).map(({ artist }) => artist)).toEqual([
		bowie,
		undefined,
		queen,
	])
})

it('takes the longer of two names at one place, and gives an artist one piece', () => {
	const latifah = { id: 'latifah', name: 'Queen Latifah' }

	expect(splitCredit('Queen Latifah, Queen, Queen', [queen, latifah])).toEqual([
		{ at: 0, text: 'Queen Latifah', artist: latifah },
		{ at: 13, text: ', ' },
		{ at: 15, text: 'Queen', artist: queen },
		{ at: 20, text: ', Queen' },
	])
})

it.each([
	['Can', 'Candlemass', undefined],
	['Can', 'Candlemass & Can', 13],
	['Can', 'Toucan and CanCan', undefined],
	['비', '비비', undefined],
	['坂本龍一', '坂本龍一と友達', 0],
])('finds %s in %s as a whole word', (name, credit, at) => {
	const artist = { id: 'x', name }

	expect(splitCredit(credit, [artist]).find((part) => part.artist)?.at).toBe(at)
})

it.each([
	['has no artist', undefined],
	['does not hold the name', [bowie]],
	['has an artist with no name', [{ id: 'x', name: '' }]],
])('gives the whole credit when it %s', (_, artists) => {
	expect(splitCredit('Queen', artists)).toEqual([{ at: 0, text: 'Queen' }])
})

it('finds the records and the name of an artist', () => {
	const both = makeRecord({ id: 'both', artists: [queen, bowie] })

	const byHand = makeRecord({ id: 'hand', artists: undefined })

	const records = [byHand, both, makeRecord()]

	expect(recordsBy('bowie', records)).toEqual([both])

	expect(artistName('bowie', records)).toBe('David Bowie')

	expect(artistName('gone', records)).toBeUndefined()
})

it('stops at the newest record that names the artist', () => {
	const newest = makeRecord({ artists: [queen, bowie] })

	const read = vi.fn(() => [{ ...bowie, name: 'Bowie' }])

	const older = {
		...makeRecord({ id: 'older' }),
		get artists() {
			return read()
		},
	}

	expect(artistName('bowie', [newest, older])).toBe('David Bowie')

	expect(read).not.toHaveBeenCalled()
})
