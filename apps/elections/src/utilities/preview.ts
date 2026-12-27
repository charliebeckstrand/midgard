import type { Region } from '../elections/regions'
import { hasRegionPages } from '../elections/regions'
import type { Contest, Election } from '../elections/registry'
import { electionPath, findContest } from '../elections/registry'
import type { CountryRace, PartySeats } from '../types'
import type { DrawerStep } from './elections-url'
import { officePath, regionPath } from './elections-url'
import type { ContestedRace, Delegation } from './race-math'
import { SHARE_DIGITS, delegation, isCalled, voteLeader, winningCandidates } from './race-math'
import type { RaceEntry } from './results'
import { entryName } from './results'
import { APP_DESCRIPTION } from './trail'

/**
 * The text of a link preview, which a message app shows for a shared address.
 * A message app keeps a preview after it sends the message. Thus a preview
 * tells only results that are called, because the count of any other race
 * becomes old.
 */

/** The results of one office, as a preview reads them. */
export type PreviewResult = {
	contest: Contest
	national: { parties: readonly PartySeats[]; whole: CountryRace | null }
	entries: readonly RaceEntry[]
}

/** What a preview is about: an election, or a region, an office, or a district of it. */
export type PreviewScope = {
	region: Region | null
	contest: Contest | null
	/** The district of a district race, such as `06`, or `null`. */
	district: string | null
}

/** The entries of the results that are in the scope of a preview. */
function scopeEntries(results: readonly PreviewResult[], scope: PreviewScope): RaceEntry[] {
	return results
		.flatMap((result) => result.entries)
		.filter(
			(entry) =>
				(scope.contest === null || entry.contest.slug === scope.contest.slug) &&
				(scope.region === null || entry.region.key === scope.region.key) &&
				(scope.district === null || entry.district === scope.district),
		)
}

/**
 * The scope of the preview of an address. An open Drawer covers the page, so
 * its step is the scope. A step with no race falls back to the step above it,
 * and then to the page, so each scope has a picture.
 *
 * @param page - The scope of the page.
 * @param step - The step of the Drawer, or `null` for a closed Drawer.
 */
export function previewScope(
	election: Election,
	results: readonly PreviewResult[],
	page: PreviewScope,
	step: DrawerStep | null,
): PreviewScope {
	if (step === null) return page

	const region = { region: step.region, contest: null, district: null }

	const office = { ...region, contest: findContest(election, step.office ?? '') ?? null }

	const race = { ...office, district: step.district }

	return [race, office, region].find((scope) => scopeEntries(results, scope).length > 0) ?? page
}

/**
 * The scope of the page whose picture shows a scope. The picture of a district
 * is the picture of its office in the region. A region with no page takes the
 * picture of its office.
 */
export function pictureScope({ region, contest }: PreviewScope): PreviewScope {
	const paged = region !== null && hasRegionPages(region.country)

	return { region: paged ? region : null, contest, district: null }
}

/** The path of the page of a scope that has a picture (`pictureScope`). */
export function scopePath(election: Election, { region, contest }: PreviewScope): string {
	if (region !== null) return regionPath(election, region, contest)

	return contest === null ? electionPath(election) : officePath(election, contest)
}

/** The name of a scope, such as `Georgia Senate`, or `null` for the whole election. */
function scopeName({ region, contest, district }: PreviewScope): string | null {
	if (region !== null && district !== null) return entryName({ region, district })

	return [region?.name, contest?.label].filter(Boolean).join(' ') || null
}

/** The title of a preview, with its own part first: `Georgia Senate, 2026 Midterms`. */
export function previewTitle(election: Election, scope: PreviewScope): string {
	const name = scopeName(scope)

	const whole = `${election.year} ${election.name}`

	return name === null ? whole : `${name}, ${whole}`
}

/**
 * The name of a party for its count of seats, such as `Democrats`, or
 * `Democrat` for one seat. A party that has no plural keeps its name.
 */
function partyNoun({ party, name, seats }: PartySeats): string {
	return seats === 1 && name !== party ? name.replace(/s$/, '') : name
}

/** The seats of each party as text, such as `56 Democrats, 44 Republicans`. */
function seatsText(parties: readonly PartySeats[]): string {
	return parties.map((party) => `${party.seats} ${partyNoun(party)}`).join(', ')
}

/** A text as a sentence. An empty text stays empty, and `Jr.` takes no second period. */
function sentence(text: string): string {
	return text === '' || text.endsWith('.') ? text : `${text}.`
}

/** The called seats of a delegation, with the names that the national race gives the parties. */
function delegationSeats({ parties }: Delegation, national: readonly PartySeats[]): PartySeats[] {
	return parties.map(({ party, slot, seats }) => ({
		party,
		slot,
		seats,
		name: national.find((held) => held.party === party)?.name ?? party,
	}))
}

/**
 * The result of one race, such as `Jon Ossoff won with 59.03%`, or an empty text
 * for a race that is not called. A race that fills more than one seat names each
 * winner, such as `Jaques Wagner won with 32.10% and Rui Costa with 31.20%`.
 */
function raceText(race: ContestedRace | undefined): string {
	if (race === undefined || !isCalled(race)) return ''

	return winningCandidates(race.candidates)
		.map(({ name, votes, percent }, index) => {
			const won = index === 0 ? ' won' : ''

			// A region can count no votes for a race with one candidate.
			const share = votes === 0 ? '' : ` with ${percent.toFixed(SHARE_DIGITS)}%`

			return `${name}${won}${share}`
		})
		.join(' and ')
}

/**
 * The leader in one region of a race for the whole country, such as `Flavio
 * Nantes Bolsonaro led with 66.57%`, or an empty text while the race is not
 * called.
 */
function partText({ candidates, called }: RaceEntry): string {
	const leader = voteLeader(candidates)

	if (!called || leader === undefined) return ''

	return `${leader.name} led with ${leader.percent.toFixed(SHARE_DIGITS)}%`
}

/**
 * The result of an office in a region: the winners of its one race, or the
 * called seats of its districts. An office with no called race gives an empty
 * text.
 */
function officeOutcome(result: PreviewResult, region: Region): string {
	const own = result.entries.filter((entry) => entry.region.key === region.key)

	const [only, ...others] = own

	if (only !== undefined && others.length === 0) {
		if (only.seats === 0) return partText(only)

		return isCalled(only)
			? winningCandidates(only.candidates)
					.map((winner) => winner.name)
					.join(' and ')
			: ''
	}

	return seatsText(
		delegationSeats(delegation(own.map((entry) => entry.candidates)), result.national.parties),
	)
}

/** The offices that head an election: a race for the whole country, and a chamber whose seats decide its control. */
function headOffices(results: readonly PreviewResult[]): PreviewResult[] {
	return results.filter(
		(result) => result.national.whole !== null || result.contest.majority !== undefined,
	)
}

/** Each office with its result, such as `Senate: Jon Ossoff. Governor: Keisha Lance Bottoms.` */
function officesText(
	results: readonly PreviewResult[],
	outcome: (result: PreviewResult) => string,
): string {
	return results
		.map((result) => ({ label: result.contest.label, text: outcome(result) }))
		.filter(({ text }) => text !== '')
		.map(({ label, text }) => sentence(`${label}: ${text}`))
		.join(' ')
}

/** The called result of a scope as text, or an empty text for none. */
function outcomeText(results: readonly PreviewResult[], scope: PreviewScope): string {
	const { region, contest } = scope

	const result = results.find((held) => held.contest.slug === contest?.slug)

	const nationalText = ({ national }: PreviewResult) =>
		national.whole === null ? seatsText(national.parties) : raceText(national.whole)

	if (region === null) {
		return result === undefined
			? officesText(headOffices(results), nationalText)
			: sentence(nationalText(result))
	}

	if (result === undefined) return officesText(results, (held) => officeOutcome(held, region))

	const [race, ...others] = scopeEntries(results, scope)

	if (race?.seats === 0) return sentence(partText(race))

	return sentence(others.length === 0 ? raceText(race) : officeOutcome(result, region))
}

/** The description of a preview: the called result of its scope, or what the app shows. */
export function previewDescription(results: readonly PreviewResult[], scope: PreviewScope): string {
	return outcomeText(results, scope) || APP_DESCRIPTION
}
