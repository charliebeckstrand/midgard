import type { CountryCode } from '../countries/types'

/**
 * The elections that the app shows. A new election is one more entry, with
 * the same routes and screens: the screens read the `depth` and the
 * `majority` of each contest, never the name of an office.
 */

/** Where the results of an office come from. */
type ContestSource =
	| {
			/** The civicAPI race that gives the race of each region and the seats of each party. */
			aggregate: number
			/** The exact election_type that civicAPI gives the aggregate and each race of this office. */
			electionType: string
			declared?: never
	  }
	| {
			/**
			 * The name of a declared result in the folder of the country. The repository
			 * holds the whole result, so the app reads no race of it.
			 */
			declared: string
			aggregate?: never
			electionType?: never
	  }

/** One office of an election, such as the Senate. */
export type Contest = ContestSource & {
	/** The segment of the office in the URL, such as `senate`. */
	slug: string
	/** The name of the office, such as `Senate`. */
	label: string
	/** The name of the office in the plural, for a list of its seats, such as `Governors`. */
	plural: string
	/**
	 * Where the races of the office sit: one for the whole `country`, one in each
	 * `region`, or one in each `district`.
	 */
	depth: 'country' | 'region' | 'district'
	/**
	 * The number of seats that the seat chart shows: the whole chamber, every
	 * governorship, or the seats of this election where the aggregate does not
	 * give the seats that are not up.
	 */
	seats: number
	/** The seats that win control. A contest with no control, such as the governors, has none. */
	majority?: number
	/**
	 * The earlier seats that the result compares with. No source of results gives
	 * them, so the repository holds them. A contest with no clear earlier count
	 * has none.
	 */
	before?: {
		/** What the seats are from, for a screen reader, such as `the 2024 election`. */
		from: string
		/** The seats of each head party (`headParties`), by the name of the party. */
		seats: Readonly<Record<string, number>>
	}
}

/** One election, such as the 2026 midterms of the US. */
export type Election = {
	year: number
	country: CountryCode
	/** The segment of the election in the URL, unique in its country and year, such as `midterms`. */
	slug: string
	/** The name of the election, such as `Midterms`. */
	name: string
	/** The election day, as an ISO date. */
	date: string
	/** The offices, in the order of the office switch. */
	contests: readonly Contest[]
}

/** The elections, newest first. */
export const ELECTIONS: readonly Election[] = [
	{
		year: 2026,
		country: 'nz',
		slug: 'general',
		name: 'General Election',
		date: '2026-11-07',
		contests: [
			{
				slug: 'house',
				label: 'House',
				plural: 'House',
				declared: '2026-house',
				depth: 'region',
				seats: 130,
				majority: 66,
				// The official result of 2023: https://elections.nz/media-and-news/2023/official-results-for-the-2023-general-election/
				before: { from: 'the 2023 election', seats: { National: 48, Labour: 34 } },
			},
		],
	},
	{
		year: 2026,
		country: 'us',
		slug: 'midterms',
		name: 'Midterms',
		date: '2026-11-03',
		contests: [
			{
				slug: 'senate',
				label: 'Senate',
				plural: 'Senate',
				aggregate: 87528,
				electionType: 'US Senate',
				depth: 'region',
				seats: 100,
				majority: 51,
				// The Senate on the election day, with the two independents who sit with the Democrats: https://en.wikipedia.org/wiki/2026_United_States_Senate_elections
				before: { from: 'the day before the election', seats: { Democratic: 47, Republican: 53 } },
			},
			{
				slug: 'house',
				label: 'House',
				plural: 'House',
				aggregate: 87524,
				electionType: 'House of Representatives',
				depth: 'district',
				seats: 435,
				majority: 218,
				// The result of 2024: https://ballotpedia.org/United_States_Congress_elections,_2026
				before: { from: 'the 2024 election', seats: { Democratic: 215, Republican: 220 } },
			},
			{
				slug: 'governor',
				label: 'Governor',
				plural: 'Governors',
				aggregate: 87535,
				electionType: 'Governor',
				depth: 'region',
				seats: 50,
				// The governors on the election day: https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections
				before: { from: 'the day before the election', seats: { Democratic: 24, Republican: 26 } },
			},
		],
	},
	{
		year: 2026,
		country: 'br',
		slug: 'general',
		name: 'General Election',
		date: '2026-10-04',
		contests: [
			{
				slug: 'president',
				label: 'President',
				plural: 'President',
				aggregate: 130870,
				electionType: 'President',
				depth: 'country',
				seats: 1,
			},
			{
				slug: 'senate',
				label: 'Senate',
				plural: 'Senate',
				aggregate: 131010,
				electionType: 'Federal Senate',
				depth: 'region',
				// Two of the three seats of each state. The other 27 are up in 2030.
				seats: 54,
			},
			{
				slug: 'governor',
				label: 'Governor',
				plural: 'Governors',
				aggregate: 131009,
				electionType: 'Governor',
				depth: 'region',
				seats: 27,
			},
		],
	},
]

/** The election of a year, a country, and a slug, or `undefined` for one the registry does not hold. */
export function findElection(year: string, country: string, slug: string): Election | undefined {
	return ELECTIONS.find(
		(election) =>
			String(election.year) === year && election.country === country && election.slug === slug,
	)
}

/** The elections of a year, and of one country where `country` is given. */
export function findElections(year: string, country?: string): Election[] {
	return ELECTIONS.filter(
		(election) =>
			String(election.year) === year && (country === undefined || election.country === country),
	)
}

/** The contest of an office slug, or `undefined` for a slug that names no office of the election. */
export function findContest(election: Election, slug: string): Contest | undefined {
	return election.contests.find((contest) => contest.slug === slug)
}

/**
 * The office of an election with one race in each region and no other office,
 * such as the House of New Zealand. A region then has nothing to show but its
 * race. `undefined` for each other election.
 */
export function soleContest({ contests }: Pick<Election, 'contests'>): Contest | undefined {
	const [only] = contests

	return contests.length === 1 && only?.depth === 'region' ? only : undefined
}

/** The path of an election, such as `/2026/us/midterms`. */
export function electionPath(election: Election): string {
	return `/${election.year}/${election.country}/${election.slug}`
}
