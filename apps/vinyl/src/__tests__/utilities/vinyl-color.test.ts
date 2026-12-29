import { expect, it } from 'vitest'
import { namesVinylColor } from '../../utilities/vinyl-color'

// People wrote most of these notes in the catalog.
it.each([
	'red vinyl',
	'limited edition, white opaque',
	'light blue',
	'Cyan',
	'purple/grey coloured vinyl',
	'Black Friday 2019, gold vinyl',
	'black vinyl, red labels',
	'red vinyl in black sleeve',
	'red vinyl with white lettering',
	'new stereo mix, red vinyl',
	'Rough Trade exclusive clear recyclable vinyl',
	'Transparent',
	'transparent red',
	'Blue/Orange Clear',
	'white/clear',
	'clear & red split',
	'black and clear',
	'white and clear blue',
	'white/clear dark red',
	'black/gray galaxy',
	'transparent red, black marble',
	'red/white mix',
	'clear, purple smoke',
	'green/green swirl',
	'clear, pink/purple splatter',
	'red/yellow-orange splatter',
	'clear brown splatter vinyl',
	'Blue/White/Clear Splatter',
	'White With Blue/Red Splatter',
	'Black vinyl with blue, green & gray splatter',
	'red/black splatter on white vinyl',
	'red, white and blue splatter on clear vinyl',
	'red splatter on transparent vinyl',
	'clear, pink/purple splatter on 180g vinyl in black sleeve',
	'white, red splatter, hype sticker on black sleeve',
	'red, blue splatter on white vinyl with black labels',
	'red, blue splatter on clear vinyl, hype sticker on front',
	'red splatter',
	'rainbow splatter',
	'remastered; white w/ red splatter; blue',
])('finds a color of the vinyl in %s', (note) => {
	expect(namesVinylColor(note)).toBe(true)
})

it.each([
	undefined,
	'united pressing',
	'textured cover',
	'white label promo',
	'white text on black cover',
	'Black Friday 2019',
	'Blue Note Classic Vinyl Series',
])('finds no color of the vinyl in %s', (note) => {
	expect(namesVinylColor(note)).toBe(false)
})
