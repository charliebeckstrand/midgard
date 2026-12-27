import { COUNTRIES } from '../countries'
import type { Region } from '../elections/regions'
import type { Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import { officePath, regionPath } from './elections-url'

/**
 * The trail of a page, which is its title: the list of every election, the
 * year, the country, the election, and on the page of a region the region, such
 * as `Elections › 2026 › United States › Midterms › Georgia`. The office is
 * not a crumb, because the office switch under the title names it. The region
 * of the Drawer is not a crumb, because the Drawer shows it.
 */

/** One crumb of the trail. */
export type Crumb = {
	label: string
	/** Where the crumb leads, or `undefined` for a crumb that leads nowhere. */
	href?: string
}

/** The label of the first crumb of each trail: the list of every election. */
const HOME_LABEL = 'Elections'

/** The trail of the page of every election. */
export function homeCrumbs(): Crumb[] {
	return [{ label: HOME_LABEL }]
}

/** The trail of the page of the elections of a year, under the list of every election. */
export function yearCrumbs(year: string): Crumb[] {
	return [{ label: HOME_LABEL, href: '/' }, { label: year }]
}

/** The trail of the page of the elections of a country in a year. */
export function countryCrumbs(year: string, countryName: string): Crumb[] {
	return [
		{ label: HOME_LABEL, href: '/' },
		{ label: year, href: `/${year}` },
		{ label: countryName },
	]
}

/**
 * The trail of a page of an election, from the list of every election down to
 * the election, and to the region on a page of a region.
 */
export function electionCrumbs(election: Election, region?: Region): Crumb[] {
	const year = String(election.year)

	const crumbs: Crumb[] = [
		...countryCrumbs(year, COUNTRIES[election.country].name).map((crumb) => ({
			...crumb,
			href: crumb.href ?? `/${year}/${election.country}`,
		})),
		{ label: election.name, href: electionPath(election) },
	]

	if (region !== undefined)
		crumbs.push({ label: region.name, href: regionPath(election, region, null) })

	return crumbs
}

/** The name of the app, after the title of each page but the home page. */
export const APP_NAME = 'Elections'

/** What the app shows: the description of each page, and of a link preview with no result to tell. */
export const APP_DESCRIPTION = 'Election results by state, district, and county.'

/**
 * The title of a page of an election, such as
 * `2026 Midterms Georgia Senate, United States`: the year, the election, each
 * name under the election, and the country. Two countries can hold an election
 * of one name in one year.
 */
export function pageTitle(election: Election, ...names: string[]): string {
	const name = [String(election.year), election.name, ...names].join(' ')

	return `${name}, ${COUNTRIES[election.country].name}`
}

/** The value of the overview in the office switch of a page, beside the slug of each office. */
export const OVERVIEW = 'overview'

/** One item of the office switch: the overview or an office. */
export type OfficeItem = {
	/** The value of the item: {@link OVERVIEW}, or the slug of an office. */
	value: string
	label: string
	/** The page of the item. */
	href: string
	/** The office has no race in the region, so the item takes no pick. */
	disabled: boolean
}

/** The region of the pages of an office switch, and the offices with a race in the region. */
export type RegionScope = { region: Region; offices: ReadonlySet<string> }

/**
 * The items of the office switch of a page: the overview, then each office.
 * Each item leads to its page: a national page, or a page of the region of
 * `scope`.
 */
export function officeItems(election: Election, scope?: RegionScope): OfficeItem[] {
	return [
		{
			value: OVERVIEW,
			label: 'Overview',
			href:
				scope === undefined ? officePath(election, null) : regionPath(election, scope.region, null),
			disabled: false,
		},
		...contestItems(election, scope?.offices, scope?.region),
	]
}

/**
 * The item of each office, such as for the office menu of the Drawer. In a
 * region, an office with no race in the region stays in the list, disabled, so
 * the list keeps its shape from region to region.
 *
 * @param election - The election of the page.
 * @param offices - The slugs of the offices with a race in the region. Omit it
 * where each office has races.
 * @param region - The region whose pages the items lead to. Omit it for the
 * national pages.
 */
export function contestItems(
	election: Election,
	offices?: ReadonlySet<string>,
	region?: Region,
): OfficeItem[] {
	return election.contests.map((contest) => ({
		value: contest.slug,
		label: contest.label,
		href:
			region === undefined ? officePath(election, contest) : regionPath(election, region, contest),
		disabled: offices !== undefined && !offices.has(contest.slug),
	}))
}
