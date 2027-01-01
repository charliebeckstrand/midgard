'use client'

import { useState } from 'react'
import { Collapse, CollapseIndicator, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { Flex } from 'ui/structure/flex'
import type { FirstRound } from '../../types'
import { CandidateList } from './race-summary'

/**
 * The first round of a race that a runoff decides, in a section that opens on a
 * click. A new search with a match opens the section. The result over it is
 * the runoff.
 */
export function FirstRoundSection({ round, query = '' }: { round: FirstRound; query?: string }) {
	// A manual choice applies only to the current search. Keep the rows mounted
	// while the reader narrows a search that already has the section open.
	const [choice, setChoice] = useState<{ query: string; open: boolean } | null>(null)

	if (choice !== null && choice.query !== query) setChoice(null)

	return (
		<Collapse
			open={choice?.open ?? query !== ''}
			onOpenChange={(open) => setChoice({ query, open })}
		>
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
