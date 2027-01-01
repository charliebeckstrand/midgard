import { Collapse, CollapseIndicator, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import type { Candidate, FirstRound } from '../../types'
import { contenders } from '../../utilities/race-math'
import { FirstRoundSection } from './first-round-section'
import { CandidateList, RaceSummary } from './race-summary'

/** Props for {@link RaceResult}. */
export type RaceResultProps = {
	/** The race, with its candidates in the order of their votes. */
	race: { candidates: Candidate[]; seats: number; reporting: number; firstRound: FirstRound | null }
	called: boolean
}

/**
 * The result of the one race of a page, over its map: the candidates who decide
 * it (`contenders`) in full, the percent reporting, and the first round of a
 * runoff. The other candidates are in a closed section, so a long list does not
 * push the map off the screen.
 */
export function RaceResult({ race, called }: RaceResultProps) {
	const shown = contenders(race)

	const others = race.candidates.slice(shown.length)

	return (
		<Stack gap="lg" className="max-w-xl">
			<RaceSummary
				candidates={shown}
				reporting={race.reporting}
				called={called}
				rows="all"
				detail
			/>

			{others.length === 0 ? null : (
				<Collapse>
					<CollapseTrigger>
						<Flex as="span" gap="sm" className="text-base/6 font-semibold">
							{others.length === 1 ? '1 more candidate' : `${others.length} more candidates`}
							<CollapseIndicator />
						</Flex>
					</CollapseTrigger>

					<CollapsePanel className="pt-4">
						<CandidateList candidates={others} detail />
					</CollapsePanel>
				</Collapse>
			)}

			{race.firstRound === null ? null : <FirstRoundSection round={race.firstRound} />}
		</Stack>
	)
}
