import type { CountryCode } from '../../countries/types'
import { findRegion } from '../../elections/regions'
import { findContest, findElection } from '../../elections/registry'

/** A regional race in the registry, for a detail read without the aggregate. */
export function makeStateEntry(raceId: number, country: CountryCode, key: string, office: string) {
	const region = findRegion(country, key)

	if (!region) throw new Error(`Missing region ${key} of ${country}.`)

	const election = findElection('2026', country, country === 'us' ? 'midterms' : 'general')
	const contest = election && findContest(election, office)

	if (!contest) throw new Error(`Missing office ${office} of ${country}.`)

	return { raceId, region, district: null, contest, candidates: [] }
}
