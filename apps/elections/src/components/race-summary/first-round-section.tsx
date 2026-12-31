'use client'

import { Collapse, CollapseIndicator, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { Flex } from 'ui/structure/flex'
import type { FirstRound } from '../../types'
import { CandidateList } from './race-summary'

/**
 * The first round of a race that a runoff decides, in a section that opens on a
 * click: each candidate with the share. The result over it is the runoff.
 */
export function FirstRoundSection({
	round,
	defaultOpen = false,
}: {
	round: FirstRound
	/**
	 * Opens the section at the start, such as for a search of the candidates.
	 * @defaultValue false
	 */
	defaultOpen?: boolean
}) {
	return (
		<Collapse defaultOpen={defaultOpen}>
			<CollapseTrigger>
				<Flex as="span" gap="sm" className="text-base/6 font-semibold">
					{round.day === null ? 'First round' : `First round, ${round.day.text}`}
					<CollapseIndicator />
				</Flex>
			</CollapseTrigger>

			<CollapsePanel className="pt-4">
				<CandidateList candidates={round.candidates} />
			</CollapsePanel>
		</Collapse>
	)
}
