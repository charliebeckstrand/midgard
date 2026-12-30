// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import { foldText } from '../../core/fold-text'
import { test } from '../helpers/property'

describe('foldText', () => {
	it('removes the accents and lowers the case', () => {
		expect(foldText('Pão de Açúcar')).toBe('pao de acucar')

		expect(foldText('Café')).toBe('cafe')

		expect(foldText('González')).toBe('gonzalez')
	})

	it.each([
		['Tromsø', 'tromso'],
		['ŁÓDŹ', 'lodz'],
		['Đà Nẵng', 'da nang'],
		['Ħamrun', 'hamrun'],
		['Ŧ', 't'],
		['Iğdır', 'igdir'],
		['Ǿ', 'o'],
	])('gives the base letter of a letter that holds no separate mark: %s', (text, folded) => {
		expect(foldText(text)).toBe(folded)
	})

	it('folds a final sigma as each other sigma', () => {
		expect(foldText('ΟΔΟΣ')).toBe('οδοσ')

		expect(foldText('οδός')).toBe('οδοσ')
	})

	it('keeps a letter whose plain form is two letters', () => {
		expect(foldText('Straße Ærø Þór')).toBe('straße æro þor')
	})

	it('keeps a ligature and a circled digit as one character', () => {
		expect(foldText('ﬁle ①')).toBe('ﬁle ①')
	})

	it('keeps the letters of a script with no accents', () => {
		expect(foldText('売上')).toBe('売上')
	})

	it('folds a query and a text to one form', () => {
		expect(foldText('CAFÉ')).toBe(foldText('cafe'))
	})

	// The Grid highlight maps a folded offset back to the text by the fold of
	// each character alone, so the two folds must agree.
	test.prop([fc.string({ unit: 'binary', maxLength: 16 })])(
		'folds a text as it folds each of its characters alone',
		(text) => {
			expect(foldText(text)).toBe([...text].map(foldText).join(''))
		},
	)
})
