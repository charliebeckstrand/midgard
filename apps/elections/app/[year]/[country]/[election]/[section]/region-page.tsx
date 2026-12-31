import { notFound } from 'next/navigation'
import { ElectionDrawer } from '@/components/election-drawer'
import { ElectionViews, RegionOfficeView, RegionOverviewView } from '@/components/election-views'
import type { Region } from '@/elections/regions'
import type { Contest, Election } from '@/elections/registry'
import type { SearchParams } from '@/server/drawer'
import { drawerSeed, readSearch } from '@/server/drawer'
import { officeMapSeed, regionOffices } from '@/server/region'
import { electionResults } from '@/server/results'
import { subregionAspect } from '@/server/subregion-shapes'
import { regionPath } from '@/utilities/elections-url'
import { regionOverline } from '@/utilities/results'
import { OVERVIEW, officeItems, pageTitle } from '@/utilities/trail'

/**
 * The page knows the initial office. Keep all views together so an office
 * switch can still show the next view without a navigation.
 */
export async function regionPage(
	election: Election,
	region: Region,
	contest: Contest | null,
	searchParams: SearchParams,
) {
	const all = await electionResults(election)

	const offices = regionOffices(all, region)

	const selected = offices.find((office) => office.contest.slug === contest?.slug)

	if (offices.length === 0 || (contest !== null && !selected)) notFound()

	// A direct link to a Drawer spends the page's map budget on the Drawer.
	const search = await readSearch(searchParams)

	const map = selected && !search.get('region') ? await officeMapSeed(region, selected) : null

	const seed = await drawerSeed(election, all, searchParams)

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
					overline: regionOverline(office.entries),
					view: (
						<RegionOfficeView
							key={office.contest.slug}
							election={election}
							region={region}
							office={office}
							aspect={aspect}
							seed={office === selected ? map : null}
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

			<ElectionDrawer election={election} seed={seed} />
		</>
	)
}
