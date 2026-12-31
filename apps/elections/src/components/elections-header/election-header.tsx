'use client'

import { useSelectedLayoutSegment } from 'next/navigation'
import type { ReactNode } from 'react'
import { findRegionBySlug } from '../../elections/regions'
import type { Election } from '../../elections/registry'
import { electionPath, findContest } from '../../elections/registry'
import { useView } from '../../hooks/use-view'
import { OVERVIEW, electionCrumbs } from '../../utilities/trail'
import { CandidateSearch } from '../candidate-search'
import { NationalMapFields } from '../national-map'
import { ElectionsHeader } from './elections-header'

/**
 * The header of the pages of an election, which its layout renders. The trail
 * ends at the election, and on a page of a state at the state, such as
 * `Elections › 2026 › United States › Midterms › Georgia`. The layout keeps
 * the header from page to page, so the header reads the segment under the
 * election for the region.
 *
 * The bar under it is on each national page, so an office switch does not move
 * the content. Its fields follow the view: the search of the candidates on the
 * overview, and the fields of the national map on an office. A page of a state
 * has nothing to search, so it has no bar.
 */
export function ElectionHeader({ election, search }: { election: Election; search?: ReactNode }) {
	const segment = useSelectedLayoutSegment()

	const region = segment === null ? undefined : findRegionBySlug(election.country, segment)

	const view = useView(electionPath(election), [
		OVERVIEW,
		...election.contests.map((contest) => contest.slug),
	])

	const contest = view === null ? undefined : findContest(election, view)

	const fields =
		contest === undefined ? (
			<CandidateSearch election={election} />
		) : (
			<NationalMapFields election={election} contest={contest} />
		)

	return (
		<ElectionsHeader
			crumbs={electionCrumbs(election, region)}
			search={search}
			bar={view === null ? null : fields}
		/>
	)
}
