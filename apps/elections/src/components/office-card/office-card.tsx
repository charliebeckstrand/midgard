import { Stack } from 'ui/structure/stack'
import type { Contest } from '../../elections/registry'
import { delegation } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { LinkCard } from '../link-card'
import { DelegationSummary, RaceSummary } from '../race-summary'

/** Props for {@link OfficeCard}: the office, its races in the region, and where a pick goes. */
export type OfficeCardProps = {
	contest: Contest
	/** The races of the office: one race of a region or of the whole country, or each district of a region. */
	entries: readonly Pick<RaceEntry, 'candidates' | 'reporting' | 'called'>[]
	/** The address of the office: the page of the office in the region, or the page with the Drawer on the office. */
	href: string
	/**
	 * Moves the Drawer to the office on a plain click, in place of the
	 * navigation. Omit it for a link to the page of the office.
	 */
	onPick?: () => void
	/** Starts the map preload when a pointer enters or presses the card, or the card gets focus. */
	onIntent?: () => void
}

/**
 * A card of one office in the overview of a region: the office, then the race
 * or the delegation of the region. The overview of an election shows an office
 * with one race for the whole country in it. An office with no race in the region shows
 * nothing. The whole card is one link. In the Drawer, a plain click moves the
 * Drawer to the office in place, as a race card does, and a new tab opens the
 * page with the Drawer on the office. On the page of a region, it is a link to
 * the page of the office in the region.
 */
export function OfficeCard({ contest, entries, onPick, onIntent, href }: OfficeCardProps) {
	const [only] = entries

	if (only === undefined) return null

	// The gap under the title is the inset of the card, as in a race card, so the
	// title stands as far from the body as from the top edge.
	return (
		<LinkCard href={href} onPick={onPick} onIntent={onIntent}>
			<Stack gap="md">
				<span className="text-base/6 font-semibold">{contest.label}</span>

				{contest.depth === 'district' ? (
					<DelegationSummary delegation={delegation(entries.map((race) => race.candidates))} />
				) : (
					<RaceSummary
						candidates={only.candidates}
						reporting={only.reporting}
						called={only.called}
					/>
				)}
			</Stack>
		</LinkCard>
	)
}
