import { fc } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import { foldText } from '../../core/fold-text'
import { highlightMatches } from '../../modules/grid/grid-highlight-utilities'
import { renderUI } from '../helpers'
import { test } from '../helpers/property'

/** The texts of the marks that `highlightMatches` puts in `text`. */
function renderMarks(text: string, query: string): string[] {
	const { container } = renderUI(<p>{highlightMatches(text, query)}</p>)

	return [...container.querySelectorAll('mark')].map((mark) => mark.textContent ?? '')
}

describe('highlightMatches', () => {
	it('marks each case-insensitive match in its original casing', () => {
		expect(renderMarks('Ada and ADA', 'ada')).toEqual(['Ada', 'ADA'])
	})

	it('marks the match after `İ`, which lowercases to two code units', () => {
		// The lower case of `İ` is two code units, but its fold is the one unit
		// `i`. The offsets after it therefore do not move.
		expect(renderMarks('İstanbul Ada', 'ada')).toEqual(['Ada'])
	})

	it('marks a query that holds `İ`', () => {
		expect(renderMarks('İzmir', 'İz')).toEqual(['İz'])
	})

	it('marks a match with the accents ignored, in its original form', () => {
		expect(renderMarks('Café and CAFE', 'cafe')).toEqual(['Café', 'CAFE'])

		expect(renderMarks('Pão de Açúcar', 'acucar')).toEqual(['Açúcar'])
	})

	it('marks a letter with a stroke, and the match after it, in its original form', () => {
		expect(renderMarks('Tromsø Łódź', 'tromso')).toEqual(['Tromsø'])

		expect(renderMarks('Tromsø Łódź', 'lodz')).toEqual(['Łódź'])
	})

	it('holds a combining accent in the mark of its letter', () => {
		expect(renderMarks('cafe\u0301 au lait', 'cafe')).toEqual(['cafe\u0301'])
	})

	it('marks a match after a character that folds to three code units', () => {
		// `각` folds to three jamo, so the folded offsets run two ahead after it.
		expect(renderMarks('각 Ada', 'ada')).toEqual(['Ada'])
	})

	it('marks two matches that meet inside one character once each', () => {
		// Each `각` folds to three jamo. Thus a match of `ᆨ가` (jamo) ends
		// inside the character where the next match starts.
		const { container } = renderUI(<p>{highlightMatches('각각각각', 'ᆨ가')}</p>)

		expect(container.textContent).toBe('각각각각')

		expect([...container.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual([
			'각각',
			'각',
			'각',
		])
	})

	it('marks the match of a final sigma, from a query with either sigma', () => {
		expect(renderMarks('Ἀθῆναι ΟΔΟΣ', 'οδος')).toEqual(['ΟΔΟΣ'])

		expect(renderMarks('Ἀθῆναι ΟΔΟΣ', 'οδοσ')).toEqual(['ΟΔΟΣ'])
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

	it('keeps the elements of the content mounted as a query comes and goes', () => {
		const content = (
			<div>
				<b>Ada</b>
				<input defaultValue="" />
				{['x', 'y'].map((key) => (
					<i key={key}>{key}</i>
				))}
			</div>
		)

		const { container, rerender } = renderUI(<div>{highlightMatches(content, '')}</div>)

		const mounted = [...container.querySelectorAll('b, input, i')]

		rerender(<div>{highlightMatches(content, 'ada')}</div>)

		expect(container.querySelector('mark')).toHaveTextContent('Ada')

		expect([...container.querySelectorAll('b, input, i')]).toEqual(mounted)

		expect(container.querySelector('input')).toBe(mounted[1])

		expect(container.querySelectorAll('i')[1]).toBe(mounted[3])

		rerender(<div>{highlightMatches(content, '')}</div>)

		expect(container.querySelector('input')).toBe(mounted[1])
	})

	it.each([
		[
			'an SVG drawing',
			<svg key="svg" aria-hidden="true">
				<text>42</text>
			</svg>,
		],
		[
			'an option of a native select',
			<select key="select" aria-label="Count">
				<option>42</option>
			</select>,
		],
	])('leaves the text of %s as it is', (_, node) => {
		const { container } = renderUI(
			<div>
				{highlightMatches(
					<span>
						{node}
						42
					</span>,
					'42',
				)}
			</div>,
		)

		// Only the text beside the element takes a mark.
		expect(container.querySelectorAll('mark')).toHaveLength(1)

		expect(container.querySelector('svg mark, select mark')).toBeNull()
	})
})
