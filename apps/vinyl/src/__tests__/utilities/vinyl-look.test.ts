import { describe, expect, it } from 'vitest'
import type { VinylLook } from '../../utilities/vinyl-look'
import { readVinylLook, vinylPaint } from '../../utilities/vinyl-look'

/** The looks that a case needs, over a plain disc. */
const look = (parts: Partial<VinylLook>): VinylLook => ({
	body: [],
	drops: [],
	swirl: false,
	sheer: false,
	...parts,
})

// People wrote most of these notes in the catalog.
describe('readVinylLook', () => {
	it.each([
		['red vinyl', { body: ['red'] }],
		['limited edition, white opaque', { body: ['white'] }],
		['light blue', { body: ['light blue'] }],
		['Cyan', { body: ['cyan'] }],
		['purple/grey coloured vinyl', { body: ['purple', 'grey'] }],
		['Black Friday 2019, gold vinyl', { body: ['gold'] }],
		['black vinyl, red labels', { body: ['black'] }],
		['red vinyl in black sleeve', { body: ['red'] }],
		['red vinyl with white lettering', { body: ['red'] }],
		['new stereo mix, red vinyl', { body: ['red'] }],
	])('reads the color of %s', (note, parts) => {
		expect(readVinylLook(note)).toEqual(look(parts))
	})

	it.each([
		['Rough Trade exclusive clear recyclable vinyl', { body: ['clear'] }],
		['Transparent', { body: ['clear'] }],
		['transparent red', { body: ['red'], sheer: true }],
		['Blue/Orange Clear', { body: ['blue', 'orange'], sheer: true }],
		['white/clear', { body: ['white', 'clear'] }],
		['clear & red split', { body: ['clear', 'red'] }],
		['black and clear', { body: ['black', 'clear'] }],
		['white and clear blue', { body: ['white', 'blue'], sheer: true }],
		['white/clear dark red', { body: ['white', 'dark red'], sheer: true }],
	])('tells clear vinyl from clear color in %s', (note, parts) => {
		expect(readVinylLook(note)).toEqual(look(parts))
	})

	it.each([
		['black/gray galaxy', { body: ['black', 'gray'], swirl: true }],
		['transparent red, black marble', { body: ['red', 'black'], swirl: true, sheer: true }],
		['red/white mix', { body: ['red', 'white'], swirl: true }],
		['clear, purple smoke', { body: ['clear', 'purple'], swirl: true }],
		['green/green swirl', { body: ['green'], swirl: true }],
	])('reads the swirl of %s', (note, parts) => {
		expect(readVinylLook(note)).toEqual(look(parts))
	})

	it.each([
		['clear, pink/purple splatter', { body: ['clear'], drops: ['pink', 'purple'] }],
		['red/yellow-orange splatter', { body: ['red'], drops: ['yellow', 'orange'] }],
		['clear brown splatter vinyl', { body: ['clear'], drops: ['brown'] }],
		['Blue/White/Clear Splatter', { body: ['blue'], drops: ['white', 'clear'] }],
		['White With Blue/Red Splatter', { body: ['white'], drops: ['blue', 'red'] }],
		[
			'Black vinyl with blue, green & gray splatter',
			{ body: ['black'], drops: ['blue', 'green', 'gray'] },
		],
		['red/black splatter on white vinyl', { body: ['white'], drops: ['red', 'black'] }],
		[
			'red, white and blue splatter on clear vinyl',
			{ body: ['clear'], drops: ['red', 'white', 'blue'] },
		],
		['red splatter on transparent vinyl', { body: ['clear'], drops: ['red'] }],
		[
			'clear, pink/purple splatter on 180g vinyl in black sleeve',
			{ body: ['clear'], drops: ['pink', 'purple'] },
		],
		['white, red splatter, hype sticker on black sleeve', { body: ['white'], drops: ['red'] }],
		[
			'red, blue splatter on white vinyl with black labels',
			{ body: ['white'], drops: ['red', 'blue'] },
		],
		[
			'red, blue splatter on clear vinyl, hype sticker on front',
			{ body: ['clear'], drops: ['red', 'blue'] },
		],
		['red splatter', { drops: ['red'] }],
		['rainbow splatter', { drops: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] }],
	])('reads the splatter of %s', (note, parts) => {
		expect(readVinylLook(note)).toEqual(look(parts))
	})

	it('takes the first disc that has a color', () => {
		expect(readVinylLook('remastered; white w/ red splatter; blue')).toEqual(
			look({ body: ['white'], drops: ['red'] }),
		)
	})

	it.each([
		undefined,
		'united pressing',
		'textured cover',
		'white label promo',
		'white text on black cover',
		'Black Friday 2019',
		'Blue Note Classic Vinyl Series',
	])('gives nothing for %s', (note) => {
		expect(readVinylLook(note)).toBeUndefined()
	})
})

it('mixes a light and a dark color', () => {
	const red = vinylPaint('red')

	expect(red).toMatch(/^#[\da-f]{6}$/)

	expect(vinylPaint('light red')).toBe(`color-mix(in oklab, ${red}, white 40%)`)

	expect(vinylPaint('dark red')).toBe(`color-mix(in oklab, ${red}, black 40%)`)
})
