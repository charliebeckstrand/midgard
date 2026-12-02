// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	type ChartTextStyle,
	ELLIPSIS,
	estimateTextFit,
	estimateTextWrap,
	tableTextFit,
} from '../../modules/chart/engine/chart-text-width'
import { textExtent } from '../../utilities/text-extent'

/** Whether `text` holds a UTF-16 surrogate without its pair. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/

describe('estimateTextFit', () => {
	it('keeps the whole text when it fits', () => {
		expect(estimateTextFit('Direct', 1, 6)).toEqual({ text: 'Direct', width: 6 })
	})

	it('cuts a text that does not fit, with an ellipsis', () => {
		expect(estimateTextFit('Organic search', 1, 8).text).toBe('Organic…')
	})

	it('cuts before a character that two code units hold, not inside it', () => {
		// The room keeps three code units, and the third is the first half of the emoji.
		const { text } = estimateTextFit('ab😀cd', 1, 4)

		expect(text).not.toMatch(LONE_SURROGATE)

		expect(text).toBe('ab…')
	})

	it('cuts before a flag, not between its two letters', () => {
		// Each flag is two regional letters of two code units each. The room keeps
		// six code units: one flag and half of the next.
		expect(estimateTextFit('🇺🇸🇫🇷🇩🇪', 1, 7).text).toBe('🇺🇸…')
	})
})

/** A style in the `sm` face whose text collapses its spaces, as SVG text does. */
const SM: ChartTextStyle = { className: '', face: 'sm' }

describe('tableTextFit', () => {
	it('measures the text with its spaces collapsed, as SVG text draws it', () => {
		const drawn = textExtent('Email newsletters', 'sm')?.width

		expect(tableTextFit(' Email  newsletters ', SM, 1000)?.width).toBe(drawn)
	})

	it('keeps each space of a style that keeps them', () => {
		const spaced = textExtent(' 42%', 'sm')?.width

		expect(tableTextFit(' 42%', { ...SM, keepsSpaces: true }, 1000)?.width).toBe(spaced)
	})

	it('keeps the whole text at its width in the table when it fits', () => {
		const width = textExtent('Direct', 'sm')?.width ?? 0

		expect(tableTextFit('Direct', SM, width)).toEqual({ text: 'Direct', width })
	})

	it('cuts a text that does not fit to its longest start that fits, with an ellipsis', () => {
		const room = textExtent(`Organic${ELLIPSIS}`, 'sm')?.width ?? 0

		expect(tableTextFit('Organic search', SM, room)).toEqual({
			text: `Organic${ELLIPSIS}`,
			width: room,
		})
	})

	it('drops the space before the ellipsis', () => {
		const room = textExtent(`Net${ELLIPSIS}`, 'sm')?.width ?? 0

		// The start `Net ` fits once its space goes, so the cut keeps no space.
		expect(tableTextFit('Net revenue', SM, room)?.text).toBe(`Net${ELLIPSIS}`)
	})

	it('keeps only the ellipsis when no character fits', () => {
		expect(tableTextFit('Revenue', SM, 1)?.text).toBe(ELLIPSIS)
	})

	it('gives null for a text that the table does not hold', () => {
		expect(tableTextFit('東京', SM, 100)).toBeNull()
	})
})

describe('estimateTextWrap', () => {
	it('breaks a text at its spaces, with as many words on each line as fit', () => {
		expect(estimateTextWrap('Net revenue by region', 11, 3)).toEqual(['Net revenue', 'by region'])
	})

	it('keeps a text that fits on one line', () => {
		expect(estimateTextWrap('Direct', 10, 3)).toEqual(['Direct'])
	})

	it('cuts the rest of a long text on its last line, with an ellipsis', () => {
		const lines = estimateTextWrap('one two three four five six', 9, 2)

		expect(lines).toEqual(['one two', 'three fo…'])

		expect(lines?.every((line) => line.length <= 9)).toBe(true)
	})

	it('keeps the words that a no-break space joins on one line', () => {
		// ICU writes a narrow no-break space (U+202F) before the day period.
		expect(estimateTextWrap('Opens 10:00\u202FAM', 9, 3)).toEqual(['Opens', '10:00\u202FAM'])
	})

	it('gives no lines when one word is longer than a line', () => {
		expect(estimateTextWrap('Supercalifragilistic sales', 10, 3)).toBeNull()
	})
})
