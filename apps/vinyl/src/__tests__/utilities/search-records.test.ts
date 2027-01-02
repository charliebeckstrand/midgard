import { expect, it, vi } from 'vitest'
import { searchRecords } from '../../utilities/search-records'
import { makeRecord } from '../fixtures'

const rainbows = makeRecord({ id: 'rainbows', catalogNumber: 'XLLP 324' })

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
	['a hyphen alone', '-', ['debut', 'pepper', 'hand']],
	['no text', ' ', ['rainbows', 'debut', 'pepper', 'hand']],
])('matches %s', (_, text, ids) => {
	expect(find(text)).toEqual(ids)
})

it.each([
	['a word of the color', 'splatter', ['clear', 'dreamsicle']],
	['the start of a word, and not its end', 'red', ['bored', 'clear']],
	['two words with a mark between them', 'clear/red', ['clear']],
	['a word of the label', 'sumerian', ['dreamsicle']],
	['a word of the title and one of the color', 'rainbows splatter', ['clear']],
	['a color that the app does not know', 'dreamsicle', ['dreamsicle']],
])('matches %s, after the records with the text in the name', (_, text, ids) => {
	const records = [
		makeRecord({ id: 'clear', color: 'Clear/Red Splatter' }),
		makeRecord({ id: 'bored', title: 'Bored' }),
		makeRecord({
			id: 'dreamsicle',
			title: 'Empty Hands',
			label: 'Sumerian Records',
			pressing: 'Dreamsicle Splattered',
		}),
	]

	expect(searchRecords(records, text).map((record) => record.id)).toEqual(ids)
})

it('reads the text once across searches and reads a replacement with the same id', () => {
	const title = vi.fn(() => 'Début')

	const record = {
		...debut,
		get title() {
			return title()
		},
	}

	expect(searchRecords([record], 'debut')).toHaveLength(1)

	expect(searchRecords([record], 'tplp31')).toHaveLength(1)

	expect(title).toHaveBeenCalledTimes(1)

	const replacement = { ...debut, title: 'Post', catalogNumber: 'TPLP51' }

	expect(searchRecords([replacement], 'debut')).toEqual([])

	expect(searchRecords([replacement], 'tplp51')).toEqual([replacement])
})

it('reads a catalog number once for words and prefixes, even across lines', () => {
	const number = vi.fn(() => 'ÉT‐1\n23')

	const record = {
		...debut,
		get catalogNumber() {
			return number()
		},
	}

	expect(searchRecords([record], 'bjork 23')).toHaveLength(1)

	expect(searchRecords([record], 'et123')).toHaveLength(1)

	expect(searchRecords([record], 'et123debut')).toHaveLength(0)

	expect(number).toHaveBeenCalledTimes(1)
})
