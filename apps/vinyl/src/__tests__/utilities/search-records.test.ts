import { expect, it } from 'vitest'
import { searchRecords } from '../../utilities/search-records'
import { makeRecord } from '../fixtures'

const rainbows = makeRecord({ id: 'rainbows', catalogNumber: 'XLLP 324', barcode: '0634904032418' })

const debut = makeRecord({ id: 'debut', title: 'Début', artist: 'Björk', catalogNumber: 'TPLP-31' })

const pepper = makeRecord({
	id: 'pepper',
	title: 'Sgt. Pepper’s “10‐inch” …',
	artist: 'The Beatles',
	catalogNumber: 'BLU 2001',
})

const byHand = makeRecord({ id: 'hand', title: 'Demo - tape', artist: 'The Neighbors' })

const find = (text: string) =>
	searchRecords([rainbows, debut, pepper, byHand], text).map((record) => record.id)

it.each([
	['a word of the title', 'rain', ['rainbows']],
	['words of the title and the artist, in any order', 'radiohead  RAIN', ['rainbows']],
	['letters with no accent', 'bjork debut', ['debut']],
	['a catalog number with other spaces', 'xllp324', ['rainbows']],
	['a catalog number with no hyphen', 'tplp 31', ['debut']],
	['the start of a catalog number', 'tplp3', ['debut']],
	['nothing in the middle of a catalog number', 'u2', []],
	['the plain marks of a keyboard', `pepper's "10-inch" ...`, ['pepper']],
	['a barcode with its zero or without', '634904032418', ['rainbows']],
	['a hyphen alone', '-', ['debut', 'pepper', 'hand']],
	['no text', ' ', ['rainbows', 'debut', 'pepper', 'hand']],
	['a part of a barcode', '63490', []],
])('matches %s', (_, text, ids) => {
	expect(find(text)).toEqual(ids)
})
