import type { PartySlot } from '../../types'
import { barColor } from '../../utilities/race-math'

/** The light step of each color that a party takes in the app. A picture has no dark mode. */
const INK: Record<ReturnType<typeof barColor>, string> = {
	blue: 'text-blue-600',
	red: 'text-red-600',
	amber: 'text-amber-600',
	zinc: 'text-zinc-500',
}

/** The text color of the slot of a party. A slot with no color of its own is zinc, as on a bar. */
export function partyInk(slot: PartySlot): string {
	return INK[barColor(slot)]
}
