import { expect, it } from 'vitest'
import { fillLengths } from '../../utilities/track-lengths'

const track = (title: string, seconds?: number) => ({ position: '', title, seconds })

it('matches the titles, and not the places, of the tracks', () => {
	const album = [track('The End.', 112), track('Dead!', 195), track('Mama', 279)]

	const filled = fillLengths([track('Dead'), track('the end'), track('Blood')], album)

	expect(filled.map(({ seconds }) => seconds)).toEqual([195, 112, undefined])
})

it('keeps a length of the pressing', () => {
	expect(fillLengths([track('Mama', 281)], [track('Mama', 279)])).toEqual([track('Mama', 281)])
})

it('gives two tracks with one title their lengths in order', () => {
	const album = [track('Interlude', 30), track('Interlude', 45)]

	const filled = fillLengths([track('Interlude'), track('Interlude'), track('Interlude')], album)

	expect(filled.map(({ seconds }) => seconds)).toEqual([30, 45, undefined])
})

it('tells apart two titles of signs only', () => {
	expect(fillLengths([track('?')], [track('!', 10), track('?', 20)])).toEqual([track('?', 20)])
})
