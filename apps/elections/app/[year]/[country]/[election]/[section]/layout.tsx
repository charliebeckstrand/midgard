import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { ElectionViews, RegionOfficeView, RegionOverviewView } from '@/components/election-views'
import type { SectionParams } from '@/server/params'
import { readSection } from '@/server/params'
import { regionOffices } from '@/server/region'
import { electionResults } from '@/server/results'
import { subregionAspect } from '@/server/subregion-shapes'
import { regionPath } from '@/utilities/elections-url'
import { OVERVIEW, officeItems, pageTitle } from '@/utilities/trail'

/**
 * The frame of a section of an election: an office, or a region. The layout of
 * the election renders the national map of an office, so an office passes its
 * page through.
 *
 * A region renders the view of each of its pages: the overview of the region
 * and each office with a race in the region. As in the layout of the election,
 * the view of the current page shows, and the other views stay mounted and
 * hidden, so a switch between the offices of the region shows a view that is
 * already rendered. The visible map reads its own county results. A page holds only its Drawer.
 */
export default async function SectionLayout({
	params,
	children,
}: {
	params: Promise<SectionParams>
	children: ReactNode
}) {
	const section = await readSection(params)

	if (section.kind === 'office') return children

	const { election, region } = section

	const offices = regionOffices(await electionResults(election), region)

	if (offices.length === 0) notFound()

	const aspect = subregionAspect(region)

	const views = {
		[OVERVIEW]: {
			title: pageTitle(election, region.name),
			heading: region.name,
			view: <RegionOverviewView election={election} region={region} offices={offices} />,
		},
		...Object.fromEntries(
			offices.map((office) => [
				office.contest.slug,
				{
					title: pageTitle(election, region.name, office.contest.label),
					heading: region.name,
					view: (
						<RegionOfficeView
							key={office.contest.slug}
							election={election}
							region={region}
							office={office}
							aspect={aspect}
						/>
					),
				},
			]),
		),
	}

	return (
		<>
			<ElectionViews
				base={regionPath(election, region, null)}
				items={officeItems(election, {
					region,
					offices: new Set(offices.map((office) => office.contest.slug)),
				})}
				views={views}
			/>

			{children}
		</>
	)
}
