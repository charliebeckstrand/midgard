// @vitest-environment node
import { fc, test } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import { foldText } from '../../core/fold-text'

describe('foldText', () => {
	it('removes the accents and lowers the case', () => {
		expect(foldText('Pão de Açúcar')).toBe('pao de acucar')

		expect(foldText('Café')).toBe('cafe')

		expect(foldText('González')).toBe('gonzalez')
	})

	it('keeps the letters of a script with no accents', () => {
		expect(foldText('売上')).toBe('売上')
	})

	it('folds a query and a text to one form', () => {
		expect(foldText('CAFÉ')).toBe(foldText('cafe'))
	})

	// The Grid highlight maps a folded offset back to the text by the fold of
	// each character alone, so the two folds must have one length.
	test.prop([fc.string({ unit: 'binary', maxLength: 16 })])(
		'gives a text the length of the folds of its characters',
		(text) => {
			const parts = [...text].map((char) => foldText(char).length)

			expect(foldText(text).length).toBe(parts.reduce((sum, length) => sum + length, 0))
		},
	)
})
