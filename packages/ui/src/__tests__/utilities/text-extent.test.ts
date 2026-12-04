// @vitest-environment node
import { fc, test } from '@fast-check/vitest'
import { Blob, Face, Feature, Font, Buffer as GlyphBuffer, shape, Variation } from 'harfbuzzjs'
import { describe, expect, it } from 'vitest'
import { FIRST_SUBSET, fontSubsets, SANS, subsetBytes } from '../../../scripts/fonts/build'
import { faceFeatures, TEXT_FACES } from '../../../scripts/fonts/text-metrics'
import { type TextFace, textExtent } from '../../utilities/text-extent'

// `textExtent` reads a table of advances, ink, and pair kerning. HarfBuzz
// shapes the text in the browser, so the table must give the advance that
// HarfBuzz gives for the whole text, in the latin subset that the browser
// loads. A table that keeps only pairs could miss a rule of the font that
// reads more than two characters.

// The subset loads at collection, which runs under no time limit.
const latin = (await fontSubsets()).find(
	(subset) => subset.family === SANS && subset.name === FIRST_SUBSET,
)

if (!latin) throw new Error('The sans family has no latin subset.')

const font = new Face(new Blob(await subsetBytes(latin, 'sfnt')))

/** The advance of `text` in `face`, in pixels, as HarfBuzz shapes the whole text. */
function shapedAdvance(text: string, face: TextFace): number {
	const spec = TEXT_FACES[face]

	const { size, weight } = spec

	const instance = new Font(font)

	instance.setVariations([new Variation('wght', weight), new Variation('opsz', size)])

	const buffer = new GlyphBuffer()

	buffer.addText(text)

	buffer.guessSegmentProperties()

	shape(
		instance,
		buffer,
		faceFeatures(spec).map((tag) => new Feature(tag)),
	)

	const units = buffer.getGlyphPositions().reduce((sum, glyph) => sum + glyph.xAdvance, 0)

	return (units / font.upem) * size
}

const FACES = Object.keys(TEXT_FACES) as TextFace[]

/** Printable ASCII and the letters of Latin-1, the text of most chart labels. */
const LABEL_CHARS = [
	...Array.from({ length: 0x7e - 0x20 + 1 }, (_, i) => String.fromCodePoint(0x20 + i)),
	...Array.from({ length: 0xff - 0xc0 + 1 }, (_, i) => String.fromCodePoint(0xc0 + i)),
	'–',
	'—',
	'…',
	'€',
	'−',
	' ',
	' ',
]

describe('textExtent', () => {
	test.prop([
		fc.constantFrom(...FACES),
		fc.array(fc.constantFrom(...LABEL_CHARS), { minLength: 1, maxLength: 24 }),
	])('gives the advance that HarfBuzz gives for the whole text', (face, chars) => {
		const text = chars.join('')

		expect(textExtent(text, face)?.advance).toBeCloseTo(shapedAdvance(text, face), 2)
	})

	it('kerns a pair', () => {
		const pair = textExtent('AV', 'sm')?.advance ?? 0

		const apart = (textExtent('A', 'sm')?.advance ?? 0) + (textExtent('V', 'sm')?.advance ?? 0)

		expect(pair).toBeLessThan(apart - 1)
	})

	it('sets tabular figures, so each digit has one advance', () => {
		expect(textExtent('1111', 'sm')?.advance).toBeCloseTo(textExtent('8888', 'sm')?.advance ?? 0)
	})

	it('keeps the proportional figures of a proportional face', () => {
		const face = 'sm-semibold-proportional'

		expect(textExtent('1111', face)?.advance).toBeLessThan(
			(textExtent('8888', face)?.advance ?? 0) - 1,
		)
	})

	it('adds the ink that paints past the advance to the width', () => {
		// The hook of the `j` paints to the left of its origin.
		const extent = textExtent('j', 'sm')

		expect(extent?.width).toBeGreaterThan(extent?.advance ?? 0)
	})

	it('adds no advance for a combining mark or a soft hyphen', () => {
		expect(textExtent('é', 'sm')?.advance).toBe(textExtent('e', 'sm')?.advance)

		expect(textExtent('co­op', 'sm')?.advance).toBe(textExtent('coop', 'sm')?.advance)
	})

	it('gives null for a character outside the latin subset', () => {
		expect(textExtent('東京', 'sm')).toBeNull()

		// A mark that the subset does not hold draws in another font too.
		expect(textExtent('a\u0331', 'sm')).toBeNull()

		expect(textExtent('Sales 📈', 'sm')).toBeNull()
	})

	it('gives an empty extent for an empty text', () => {
		expect(textExtent('', 'xs-medium')).toEqual({ advance: 0, width: 0 })
	})
})
