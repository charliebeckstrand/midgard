import type { ReactNode } from 'react'
import { ElectionRacesProvider } from '@/components/election-drawer'
import { ElectionViews, OfficeView, OverviewView } from '@/components/election-views'
import { ElectionHeader } from '@/components/elections-header'
import { AtlasSwitch, NationalAtlasProvider } from '@/components/national-map'
import { PageColumn } from '@/components/page-frame'
import { RaceSearch, RaceSearchProvider } from '@/components/race-search'
import { atlasLabels } from '@/countries/atlases'
import { ELECTIONS, electionPath } from '@/elections/registry'
import type { ElectionParams } from '@/server/params'
import { readElection } from '@/server/params'
import { electionResults } from '@/server/results'
import { packOffices } from '@/utilities/office-pack'
import { raceKind } from '@/utilities/results'
import { OVERVIEW, officeItems, pageTitle } from '@/utilities/trail'

/**
 * The elections of the registry, which prerender with the build. The static
 * shell of each page holds this layout with its results. Cache Components
 * serves the shell, and renders the next one in the background. Thus a visit
 * does not wait for civicAPI, and a link prefetches the election with its code
 * before the click.
 */
export function generateStaticParams(): ElectionParams[] {
	return ELECTIONS.map((election) => ({
		year: String(election.year),
		country: election.country,
		election: election.slug,
	}))
}

/**
 * The frame of the pages of an election. The header lives here, not in each
 * page, so a navigation inside the election keeps it in place. Its trail ends
 * at the election, or at the region on a page of a region: the office switch
 * names the office, and the Drawer names the region that it shows. There is no
 * loading page: a navigation keeps the page in view until the next page is
 * whole, and a reload paints the whole page in its first frame.
 *
 * The layout also gives the races of each office to the Drawer of each page
 * and to the search in the header. A navigation between the pages keeps the
 * layout, so the races do not travel again with each page. The search and the
 * Drawer also share the state of the search, so the Drawer of a pick can lead
 * back to the search. The `AtlasSwitch` beside the office switch, the bar under
 * the header, and the national maps share the atlas that the maps draw.
 *
 * The layout renders the view of each page: the overview and the national map
 * of each office. The view of the current page shows, and the other views stay
 * mounted and hidden, so a switch shows a view that is already rendered. On a
 * page of a region, each of these views is hidden, and the page renders the views
 * of the region with its Drawer.
 */
export default async function ElectionLayout({
	params,
	children,
}: {
	params: Promise<ElectionParams>
	children: ReactNode
}) {
	const election = await readElection(params)

	const results = await electionResults(election)

	const races = packOffices(results)

	const views = {
		[OVERVIEW]: {
			title: pageTitle(election),
			heading: 'Overview',
			view: <OverviewView election={election} results={results} />,
		},
		...Object.fromEntries(
			results.map((result) => [
				result.contest.slug,
				{
					title: pageTitle(election, result.contest.label),
					heading: result.contest.plural,
					overline: raceKind(result.national.whole),
					view: <OfficeView key={result.contest.slug} election={election} result={result} />,
					control: <AtlasSwitch labels={atlasLabels(election.country)} />,
				},
			]),
		),
	}

	return (
		<ElectionRacesProvider races={races}>
			<RaceSearchProvider>
				<NationalAtlasProvider>
					<PageColumn
						header={
							<ElectionHeader election={election} search={<RaceSearch election={election} />} />
						}
					>
						<ElectionViews
							base={electionPath(election)}
							items={officeItems(election)}
							views={views}
						/>

						{children}
					</PageColumn>
				</NationalAtlasProvider>
			</RaceSearchProvider>
		</ElectionRacesProvider>
	)
}
