import { expect, it } from 'vitest'
import { artistName, recordsBy, splitCredit } from '../../utilities/artist-credit'
import { makeRecord } from '../fixtures'

const queen = { id: 'queen', name: 'Queen' }

const bowie = { id: 'bowie', name: 'David Bowie' }

it('splits a credit at the names of its artists', () => {
	expect(splitCredit('Queen & David Bowie', [queen, bowie])).toEqual([
		{ at: 0, text: 'Queen', id: 'queen' },
		{ at: 5, text: ' & ' },
		{ at: 8, text: 'David Bowie', id: 'bowie' },
	])

	expect(splitCredit('The Queen (live)', [queen])).toEqual([
		{ at: 0, text: 'The ' },
		{ at: 4, text: 'Queen', id: 'queen' },
		{ at: 9, text: ' (live)' },
	])
})

it('finds each artist in a credit of another order', () => {
	expect(splitCredit('David Bowie & Queen', [queen, bowie]).map(({ id }) => id)).toEqual([
		'bowie',
		undefined,
		'queen',
	])
})

it('takes the longer of two names at one place, and gives an artist one piece', () => {
	const latifah = { id: 'latifah', name: 'Queen Latifah' }

	expect(splitCredit('Queen Latifah, Queen, Queen', [queen, latifah])).toEqual([
		{ at: 0, text: 'Queen Latifah', id: 'latifah' },
		{ at: 13, text: ', ' },
		{ at: 15, text: 'Queen', id: 'queen' },
		{ at: 20, text: ', Queen' },
	])
})

it('finds a name only as whole words, and in a script that writes no space', () => {
	const can = { id: 'can', name: 'Can' }

	const sakamoto = { id: 'sakamoto', name: '坂本龍一' }

	const ids = (credit: string) =>
		splitCredit(credit, [can, sakamoto]).flatMap(({ at, id }) => (id ? [[at, id]] : []))

	expect(ids('Candlemass')).toEqual([])

	expect(ids('Candlemass & Can')).toEqual([[13, 'can']])

	expect(ids('坂本龍一と友達')).toEqual([[0, 'sakamoto']])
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
