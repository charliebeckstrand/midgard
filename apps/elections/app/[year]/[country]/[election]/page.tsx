import type { Metadata } from 'next'
import { ElectionDrawer } from '@/components/election-drawer'
import type { SearchParams } from '@/server/drawer'
import { drawerSeed } from '@/server/drawer'
import type { ElectionParams } from '@/server/params'
import { readElection } from '@/server/params'
import { ELECTION_SCOPE, readPreview } from '@/server/preview'
import { electionResults } from '@/server/results'
import { pageTitle } from '@/utilities/trail'

type Params = { params: Promise<ElectionParams>; searchParams: SearchParams }

/** The page reads the results before it renders, so the first frame has them. */
export const instant = false

export async function generateMetadata({ params, searchParams }: Params): Promise<Metadata> {
	const election = await readElection(params)

	return {
		title: pageTitle(election),
		openGraph: await readPreview(election, ELECTION_SCOPE, searchParams),
	}
}

/** The overview of an election. The layout renders its view; the page holds the Drawer. */
export default async function OverviewPage({ params, searchParams }: Params) {
	const election = await readElection(params)

	const results = await electionResults(election)

	const seed = await drawerSeed(election, results, searchParams)

	return <ElectionDrawer election={election} seed={seed} />
}
