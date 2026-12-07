import { fc, test } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import { foldText } from '../../core/fold-text'
import { highlightMatches } from '../../modules/grid/grid-highlight-utilities'
import { renderUI } from '../helpers'

/** The texts of the marks that `highlightMatches` puts in `text`. */
function renderMarks(text: string, query: string): string[] {
	const { container } = renderUI(<p>{highlightMatches(text, query)}</p>)

	return [...container.querySelectorAll('mark')].map((mark) => mark.textContent ?? '')
}

describe('highlightMatches', () => {
	it('marks each case-insensitive match in its original casing', () => {
		expect(renderMarks('Ada and ADA', 'ada')).toEqual(['Ada', 'ADA'])
	})

	it('marks the match after a character that lowercases to two code units', () => {
		// `İ` lowercases to `i̇`, two code units, so the lowered offsets run one
		// ahead of the original ones after it.
		expect(renderMarks('İstanbul Ada', 'ada')).toEqual(['Ada'])
	})

	it('marks a query that holds a character that lowercases to two code units', () => {
		expect(renderMarks('İzmir', 'İz')).toEqual(['İz'])
	})

	it('marks a match with the accents ignored, in its original form', () => {
		expect(renderMarks('Café and CAFE', 'cafe')).toEqual(['Café', 'CAFE'])

		expect(renderMarks('Pão de Açúcar', 'acucar')).toEqual(['Açúcar'])
	})

	it('holds a combining accent in the mark of its letter', () => {
		expect(renderMarks('cafe\u0301 au lait', 'cafe')).toEqual(['cafe\u0301'])
	})

	it('marks a match after a character that folds to two code units', () => {
		// `각` folds to two jamo, so the folded offsets run one ahead after it.
		expect(renderMarks('각 Ada', 'ada')).toEqual(['Ada'])
	})

	it('marks two matches that meet inside one character once each', () => {
		// Each `각` folds to the jamo `각`, so a match of `ᆨ가` ends inside the
		// character where the next match starts.
		const { container } = renderUI(<p>{highlightMatches('각각각각', 'ᆨ가')}</p>)

		expect(container.textContent).toBe('각각각각')

		expect([...container.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual([
			'각각',
			'각',
			'각',
		])
	})

	it('marks the match of a final sigma, which the case of the full text gives', () => {
		expect(renderMarks('Ἀθῆναι ΟΔΟΣ', 'οδος')).toEqual(['ΟΔΟΣ'])
	})

	it('marks nothing for a query that folds to no text', () => {
		expect(renderMarks('Café', '\u0301')).toEqual([])
	})

	test.prop([fc.string({ unit: 'grapheme', maxLength: 12 }), fc.nat(), fc.nat()])(
		'keeps the text whole, and marks a text whose fold holds the query',
		(text, start, size) => {
			const folded = foldText(text)

			const at = start % (folded.length + 1)

			const query = folded.slice(at, at + 1 + (size % 3))

			const { container, unmount } = renderUI(<p>{highlightMatches(text, query)}</p>)

			const whole = container.textContent

			const marks = [...container.querySelectorAll('mark')].map((mark) => mark.textContent ?? '')

			unmount()

			expect(whole).toBe(text)

			expect(marks.length > 0).toBe(query !== '')

			expect(marks.every((mark) => mark !== '')).toBe(true)
		},
	)
})
