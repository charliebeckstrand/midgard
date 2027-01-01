import type { PaletteSlot, PartySlot } from '../../types'

/**
 * The light step of each color that a party takes in the app, as a swatch shows
 * it. A picture has no dark mode.
 */
const INK: Record<PaletteSlot, string> = {
	blue: 'text-blue-600',
	red: 'text-red-600',
	amber: 'text-amber-600',
	orange: 'text-orange-600',
	violet: 'text-violet-600',
	sky: 'text-sky-600',
	rose: 'text-rose-600',
	green: 'text-green-600',
	zinc: 'text-zinc-500',
}

/** The light step of a `light-dark(…)` color, which can be a function such as `rgb(…)`. */
const LIGHT_STEP = /^light-dark\(\s*([^(),]+(?:\([^)]*\))?)\s*,/i

/** The text color of a layer: a class of `tw`, or a style for a color that no class holds. */
export type Ink = { tw?: string; style?: { color: string } }

/**
 * The ink of a party: the light step of its slot, or of its raw color. A raw
 * color is a style, because `tw` splits a class at each space.
 * `ImageResponse` cannot read `oklch(…)`, so a party has a hex or an `rgb(…)` color.
 */
export function partyInk(color: PartySlot): Ink {
	return Object.hasOwn(INK, color)
		? { tw: INK[color as PaletteSlot] }
		: { style: { color: LIGHT_STEP.exec(color)?.[1] ?? color } }
}
