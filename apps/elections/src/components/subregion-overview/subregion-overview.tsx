import { Placeholder } from 'ui/placeholder'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { SubregionRace } from '../../types'
import type { DrawerStep } from '../../utilities/elections-url'
import { drawerHref } from '../../utilities/elections-url'
import type { OfficeRaces } from '../../utilities/results'
import { entryKey, entryStep, officeRaceName, raceKind } from '../../utilities/results'
import { LinkCard } from '../link-card'
import { RaceHeading } from '../race-heading'
import { RaceSummary } from '../race-summary'
import type { ReadError } from '../retry-alert'
import { RetryAlert } from '../retry-alert'

/** Props for {@link SubregionOverview}. */
export type SubregionOverviewProps = {
	/** The id of the subregion. */
	id: string
	/** The level of the subregion in a sentence, such as `county`. */
	level: string
	/** The races of each office in the region of the subregion. */
	offices: readonly OfficeRaces[]
	/** The races of the subregion, or `undefined` while they load or after they fail. */
	races: readonly SubregionRace[] | undefined
	/** A failed first read or refresh, or `null`. */
	error: ReadError | null
	/** The path of the page, for the address of each card. */
	path: string
	/** Moves the Drawer to a step. */
	go: (step: DrawerStep) => void
}

/**
 * The overview of a subregion, such as a county: a card of each race on its
 * ballots, with the votes of the subregion only. A card leads to the race in
 * the subregion. A subregion can be in more than one district, and each of
 * those districts has a card.
 *
 * Until the races load, each office of the region holds the place of one card.
 */
export function SubregionOverview({
	id,
	level,
	offices,
	races,
	error,
	path,
	go,
}: SubregionOverviewProps) {
	if (error !== null && races === undefined) {
		return <RetryAlert description={`The results of this ${level} did not load.`} error={error} />
	}

	if (races === undefined) {
		return (
			<Stack gap="lg" aria-busy="true">
				{offices.map(({ contest, entries }) =>
					entries.length === 0 ? null : <Placeholder key={contest.slug} className="h-44" />,
				)}
			</Stack>
		)
	}

	const byRace = new Map(races.map((race) => [race.raceId, race]))

	return (
		<Stack gap="lg">
			{error === null ? null : <RetryAlert error={error} refresh={null} />}

			{races.length === 0 ? <Text tone="muted">No results yet.</Text> : null}

			{offices.flatMap(({ entries }) =>
				entries.flatMap((entry) => {
					const race = byRace.get(entry.raceId)

					if (race === undefined) return []

					const target = { ...entryStep(entry), subregion: id }

					return [
						<LinkCard
							key={entryKey(entry)}
							href={drawerHref(path, target)}
							onPick={() => go(target)}
						>
							<Stack gap="md">
								<RaceHeading overline={raceKind(entry)}>
									<span className="text-base/6 font-semibold">{officeRaceName(entry)}</span>
								</RaceHeading>

								<RaceSummary
									candidates={race.candidates}
									reporting={race.reporting}
									called={entry.called}
								/>
							</Stack>
						</LinkCard>,
					]
				}),
			)}
		</Stack>
	)
}
