import type { Metadata } from 'next'
import type { SearchParams } from '@/server/drawer'
import type { RegionOfficeParams } from '@/server/params'
import { readRegionOffice } from '@/server/params'
import { readPreview } from '@/server/preview'
import { pageTitle } from '@/utilities/trail'
import { regionPage } from '../region-page'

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

/** The page of one office in a state, such as the Senate in Georgia. */
export default async function RegionOfficePage({ params, searchParams }: Params) {
	const { election, region, contest } = await readRegionOffice(params)

	return regionPage(election, region, contest, searchParams)
}
