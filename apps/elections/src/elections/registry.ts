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
			/**
			 * The civicAPI race of the runoff of each region that has one, by the key of
			 * the region, such as `la-05`. The result of the runoff replaces the result
			 * of that region in the aggregate, including any seats already called.
			 */
			runoffs?: Readonly<Record<string, number>>
			/** The civicAPI race of the runoff of a race for the whole country. */
			runoff?: number
			/** Keys of special elections. The aggregate omits the election names. */
			specials?: readonly string[]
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
			specials?: never
			runoffs?: never
			runoff?: never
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
	/** The day of the runoffs of this election, where it has any. */
	runoffDate?: string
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
			},
		],
	},
	{
		year: 2026,
		country: 'us',
		slug: 'midterms',
		name: 'Midterms',
		date: '2026-11-03',
		runoffDate: '2026-12-12',
		contests: [
			{
				slug: 'senate',
				label: 'Senate',
				plural: 'Senate',
				aggregate: 87528,
				electionType: 'US Senate',
				specials: ['fl', 'oh'],
				depth: 'region',
				seats: 100,
				majority: 51,
			},
			{
				slug: 'house',
				label: 'House',
				plural: 'House',
				aggregate: 87524,
				electionType: 'House of Representatives',
				runoffs: { 'la-05': 192000, 'la-06': 192001 },
				depth: 'district',
				seats: 435,
				majority: 218,
			},
			{
				slug: 'governor',
				label: 'Governor',
				plural: 'Governors',
				aggregate: 87535,
				electionType: 'Governor',
				depth: 'region',
				seats: 50,
			},
		],
	},
	{
		year: 2026,
		country: 'br',
		slug: 'general',
		name: 'General Election',
		date: '2026-10-04',
		runoffDate: '2026-10-25',
		contests: [
			{
				slug: 'president',
				label: 'President',
				plural: 'President',
				aggregate: 130870,
				electionType: 'President',
				runoff: 162819,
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
				runoffs: { ac: 162820, am: 162821, df: 162822, es: 162823, rn: 162824, to: 162826 },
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
