import type { PartySlot } from '../../types'

/**
 * The light step of each color that a party takes in the app, as a swatch shows
 * it. A picture has no dark mode.
 */
const INK: Record<PartySlot, string> = {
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

/** The light step of a `light-dark(…)` color. */
const LIGHT_STEP = /^light-dark\((#[0-9a-f]+),/i

/** The text color of a party: the light step of its slot, or of its raw color. */
export function partyInk(color: string): string {
	return Object.hasOwn(INK, color)
		? INK[color as PartySlot]
		: `text-[${LIGHT_STEP.exec(color)?.[1] ?? color}]`
}
