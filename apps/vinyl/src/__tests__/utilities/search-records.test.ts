import { expect, it } from 'vitest'
import { searchRecords } from '../../utilities/search-records'
import { makeRecord } from '../fixtures'

const rainbows = makeRecord({ id: 'rainbows', catalogNumber: 'XLLP 324', barcode: '0634904032418' })

const debut = makeRecord({ id: 'debut', title: 'Début', artist: 'Björk', catalogNumber: 'TPLP-31' })

const byHand = makeRecord({ id: 'hand', title: 'Demo - tape', artist: 'The Neighbors' })

const find = (text: string) =>
	searchRecords([rainbows, debut, byHand], text).map((record) => record.id)

it.each([
	['a word of the title', 'rain', ['rainbows']],
	['words of the title and the artist, in any order', 'radiohead  RAIN', ['rainbows']],
	['letters with no accent', 'bjork debut', ['debut']],
	['a catalog number with other spaces', 'xllp324', ['rainbows']],
	['a catalog number with no hyphen', 'tplp 31', ['debut']],
	['a barcode with its zero or without', '634904032418', ['rainbows']],
	['a hyphen alone', '-', ['debut', 'hand']],
	['no text', ' ', ['rainbows', 'debut', 'hand']],
	['a part of a barcode', '63490', []],
])('matches %s', (_, text, ids) => {
	expect(find(text)).toEqual(ids)
})
