import { Card } from 'ui/card'
import { Link } from 'ui/link'
import { Stack } from 'ui/structure/stack'
import type { Contest } from '../../elections/registry'
import { inPlaceClick } from '../../utilities/in-place-click'
import { delegation } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { DelegationSummary, RaceSummary } from '../race-summary'

/** Props for {@link OfficeCard}: the office, its races in the state, and where a pick goes. */
export type OfficeCardProps = {
	contest: Contest
	/** The races of the office in the state: one statewide race, or each district. */
	entries: readonly RaceEntry[]
	/** The address of the office: the page of the office in the state, or the page with the Drawer on the office. */
	href: string
	/**
	 * Moves the Drawer to the office on a plain click, in place of the
	 * navigation. Omit it for a link to the page of the office.
	 */
	onPick?: () => void
}

/**
 * A card of one office in the overview of a state: the office, then the race
 * or the delegation of the state. An office with no race in the state shows
 * nothing. The whole card is one link. In the Drawer, a plain click moves the
 * Drawer to the office in place, as a race card does, and a new tab opens the
 * page with the Drawer on the office. On the page of a state, it is a link to
 * the page of the office in the state.
 */
export function OfficeCard({ contest, entries, onPick, href }: OfficeCardProps) {
	const [only] = entries

	if (only === undefined) return null

	// The gap under the title is the inset of the card, as in a race card, so the
	// title stands as far from the body as from the top edge.
	const body = (
		<Stack gap="md">
			<span className="text-base/6 font-semibold">{contest.label}</span>

			{contest.depth === 'district' ? (
				<DelegationSummary delegation={delegation(entries.map((race) => race.candidates))} />
			) : (
				<RaceSummary candidates={only.candidates} reporting={only.reporting} called={only.called} />
			)}
		</Stack>
	)

	// A link of the Drawer moves it in place, so it takes no router link and no prefetch.
	const link =
		onPick === undefined ? { render: <Link href={href} /> } : { onClick: inPlaceClick(onPick) }

	return (
		<Card href={href} {...link} className="h-full transition-shadow hover:shadow-md">
			{body}
		</Card>
	)
}
