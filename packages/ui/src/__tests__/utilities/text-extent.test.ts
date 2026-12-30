// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { Blob, Face, Feature, Font, Buffer as GlyphBuffer, Variation, shape } from 'harfbuzzjs'
import { describe, expect, it } from 'vitest'
import { subsetBytes, textSubset } from '../../../scripts/fonts/build'
import { TEXT_FACES, faceFeatures } from '../../../scripts/fonts/text-metrics'
import type { TextFace } from '../../utilities/text-extent'
import { textExtent } from '../../utilities/text-extent'
import { test } from '../helpers/property'

// `textExtent` reads a table of the substitutions, advances, ink, and pair
// kerning of the glyphs of the font. HarfBuzz shapes the text in the browser,
// so the table must give the advance that HarfBuzz gives for the whole text,
// in the basic and latin subsets that the browser loads (`textSubset`). A
// rule of the font can read more than two characters, so the test shapes the
// whole text and not each pair.

// The subset loads at collection, which runs under no time limit.
const font = new Face(new Blob(await subsetBytes(await textSubset(), 'sfnt')))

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

	// A rule of the font that reads three characters or more, which a table of pairs cannot hold.
	it.each([
		// The font raises a colon between two figures (`calt`), and a pair sees one figure only.
		['6:7 ', 'sm-semibold-proportional'],
		['12:30', 'sm-semibold-proportional'],
		// The ligatures of `liga` join up to three letters, and the ligature kerns as one glyph.
		['ffi', 'sm'],
		['fff', 'sm'],
		['ffff', 'sm-medium'],
		['ttt', 'xs-semibold'],
		// A colon and a tilde join, and each next tilde joins the line (`calt`).
		[':~~~', 'sm-semibold-proportional'],
		// HarfBuzz skips an ignorable character when it matches a rule.
		['f­i', 'sm'],
		['6­:7', 'sm-semibold-proportional'],
		// HarfBuzz composes `i` and the acute into `í`, so `fí` is no ligature.
		['fi\u0301', 'sm'],
	] satisfies [string, TextFace][])(
		'gives the advance that HarfBuzz gives for %j in %s',
		(text, face) => {
			expect(textExtent(text, face)?.advance).toBeCloseTo(shapedAdvance(text, face), 2)
		},
	)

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

	it('composes a letter and a combining mark into one letter, as HarfBuzz does', () => {
		expect(textExtent('Cafe\u0301', 'sm')).toEqual(textExtent('Caf\u00e9', 'sm'))
	})

	it('adds no advance for a soft hyphen', () => {
		expect(textExtent('co\u00adop', 'sm')?.advance).toBe(textExtent('coop', 'sm')?.advance)
	})

	it('gives null for a character outside the basic and latin subsets', () => {
		expect(textExtent('東京', 'sm')).toBeNull()

		// A mark that the subset does not hold draws in another font too.
		expect(textExtent('a\u0331', 'sm')).toBeNull()

		// The font applies rules to a mark that makes no letter of the subset, and the table does not hold them.
		expect(textExtent('fi\u0303', 'sm')).toBeNull()

		expect(textExtent('Sales 📈', 'sm')).toBeNull()
	})

	it('gives an empty extent for an empty text', () => {
		expect(textExtent('', 'xs-medium')).toEqual({ advance: 0, width: 0 })
	})

	it('gives the extent that it found for a text again', () => {
		expect(textExtent('Revenue', 'sm')).toBe(textExtent('Revenue', 'sm'))
	})

	it('keeps the extent of a text apart from the same text with a space at its end', () => {
		const bare = textExtent('Q2', 'sm')?.advance ?? 0

		expect(textExtent('Q2 ', 'sm')?.advance).toBeGreaterThan(bare)
	})

	it('shapes a text again after the extents of its face pass the limit', () => {
		const first = textExtent('Q1', 'sm')

		// More texts than the limit of one face.
		for (let index = 0; index < 5000; index++) textExtent(`Row ${index}`, 'sm')

		const again = textExtent('Q1', 'sm')

		expect(again).not.toBe(first)

		expect(again).toEqual(first)
	})
})
