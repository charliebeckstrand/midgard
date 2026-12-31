import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ElectionDrawer } from '@/components/election-drawer'
import { findElection } from '@/elections/registry'
import type { SearchParams } from '@/server/drawer'
import { drawerSeed } from '@/server/drawer'
import type { ElectionParams, SectionParams } from '@/server/params'
import { readSection } from '@/server/params'
import { ELECTION_SCOPE, readPreview } from '@/server/preview'
import { electionResults } from '@/server/results'
import { pageTitle } from '@/utilities/trail'
import { regionPage } from './region-page'

type Params = { params: Promise<SectionParams>; searchParams: SearchParams }

/**
 * The offices of each election of the registry, which prerender with the
 * build, as the layout does. A region renders on its first visit.
 */
export function generateStaticParams({
	params,
}: {
	params: ElectionParams
}): { section: string }[] {
	const election = findElection(params.year, params.country, params.election)

	return (election?.contests ?? []).map((contest) => ({ section: contest.slug }))
}

/** The page reads the results before it renders, so the first frame has them. */
export const instant = false

export async function generateMetadata({ params, searchParams }: Params): Promise<Metadata> {
	const section = await readSection(params)

	const { election } = section

	const name = section.kind === 'office' ? section.contest.label : section.region.name

	const own = section.kind === 'office' ? { contest: section.contest } : { region: section.region }

	return {
		title: pageTitle(election, name),
		openGraph: await readPreview(election, { ...ELECTION_SCOPE, ...own }, searchParams),
	}
}

/** The overview of a region, or the Drawer for the national view of an office. */
export default async function SectionPage({ params, searchParams }: Params) {
	const section = await readSection(params)

	const { election } = section

	if (section.kind === 'region') return regionPage(election, section.region, null, searchParams)

	const all = await electionResults(election)

	if (
		!all.some(({ contest, entries }) => contest.slug === section.contest.slug && entries.length > 0)
	)
		notFound()

	const seed = await drawerSeed(election, all, searchParams)

	return <ElectionDrawer election={election} seed={seed} />
}
