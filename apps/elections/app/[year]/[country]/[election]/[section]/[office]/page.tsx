import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ElectionDrawer } from '@/components/election-drawer'
import type { SearchParams } from '@/server/drawer'
import { drawerSeed } from '@/server/drawer'
import type { RegionOfficeParams } from '@/server/params'
import { readRegionOffice } from '@/server/params'
import { readPreview } from '@/server/preview'
import { electionResults } from '@/server/results'
import { pageTitle } from '@/utilities/trail'

type Params = { params: Promise<RegionOfficeParams>; searchParams: SearchParams }

/** The page reads the results before it renders, so the first frame has them. */
export const instant = false

export async function generateMetadata({ params, searchParams }: Params): Promise<Metadata> {
	const { election, region, contest } = await readRegionOffice(params)

	return {
		title: pageTitle(election, region.name, contest.label),
		openGraph: await readPreview(election, { region, contest, district: null }, searchParams),
	}
}

/**
 * The page of an office in a state, such as the Senate in Georgia. The layout
 * of the region renders its view; the page holds the Drawer. An office with no
 * race in the region renders the not-found page.
 */
export default async function RegionOfficePage({ params, searchParams }: Params) {
	const { election, region, contest } = await readRegionOffice(params)

	const all = await electionResults(election)

	const entries = all.flatMap((result) => result.entries)

	if (
		!entries.some((entry) => entry.contest.slug === contest.slug && entry.region.key === region.key)
	) {
		notFound()
	}

	const seed = await drawerSeed(election, all, searchParams)

	return <ElectionDrawer election={election} seed={seed} />
}
