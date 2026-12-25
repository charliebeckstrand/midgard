import type { PartySlot } from '../../types'
import { barColor } from '../../utilities/race-math'

/** The colors of a party in a picture: its text, and its fill. */
type PartyInk = { text: string; fill: string }

/** The light step of each color that a party takes in the app. A picture has no dark mode. */
const INK: Record<ReturnType<typeof barColor>, PartyInk> = {
	blue: { text: 'text-blue-600', fill: 'bg-blue-600' },
	red: { text: 'text-red-600', fill: 'bg-red-600' },
	amber: { text: 'text-amber-600', fill: 'bg-amber-600' },
	zinc: { text: 'text-zinc-500', fill: 'bg-zinc-500' },
}

/** The colors of the slot of a party. A slot with no color of its own is zinc, as on a bar. */
export function partyInk(slot: PartySlot): PartyInk {
	return INK[barColor(slot)]
}
