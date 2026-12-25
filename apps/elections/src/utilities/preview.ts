import type { Contest, Election } from '../elections/registry'
import { electionPath, findContest } from '../elections/registry'
import type { UsState } from '../elections/us-states'
import type { Candidate, PartySeats } from '../types'
import type { DrawerStep } from './elections-url'
import { officePath, statePath } from './elections-url'
import type { Delegation } from './race-math'
import { SHARE_DIGITS, delegation } from './race-math'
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
	national: { parties: readonly PartySeats[] }
	entries: readonly RaceEntry[]
}

/** What a preview is about: an election, or a state, an office, or a district of it. */
export type PreviewScope = {
	state: UsState | null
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
				(scope.state === null || entry.state.key === scope.state.key) &&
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

	const state = { state: step.region, contest: null, district: null }

	const office = { ...state, contest: findContest(election, step.office ?? '') ?? null }

	const race = { ...office, district: step.district }

	return [race, office, state].find((scope) => scopeEntries(results, scope).length > 0) ?? page
}

/** The path of the page that shows a scope. The page of a district is the page of its office in the state. */
export function scopePath(election: Election, { state, contest }: PreviewScope): string {
	if (state !== null) return statePath(election, state, contest)

	return contest === null ? electionPath(election) : officePath(election, contest)
}

/** The name of a scope, such as `Georgia Senate`, or `null` for the whole election. */
export function scopeName({ state, contest, district }: PreviewScope): string | null {
	if (state !== null && district !== null) return entryName({ state, district })

	return [state?.name, contest?.label].filter(Boolean).join(' ') || null
}

/** The title of a preview, with its own part first: `Georgia Senate, 2026 Midterms`. */
export function previewTitle(election: Election, scope: PreviewScope): string {
	const name = scopeName(scope)

	const whole = `${election.year} ${election.name}`

	return name === null ? whole : `${name}, ${whole}`
}

/** The name of a party for its count of seats, such as `Democrats`, or `Democrat` for one seat. */
export function partyNoun({ name, seats }: PartySeats): string {
	return seats === 1 ? name.replace(/s$/, '') : name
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
export function delegationSeats(
	{ parties }: Delegation,
	national: readonly PartySeats[],
): PartySeats[] {
	return parties.map(({ party, slot, seats }) => ({
		party,
		slot,
		seats,
		name: national.find((held) => held.party === party)?.name ?? party,
	}))
}

/** The candidate that won a race, or `undefined` for a race that is not called. */
function raceWon(entry: RaceEntry | undefined): Candidate | undefined {
	return entry?.candidates.find((candidate) => candidate.winner)
}

/** The result of one race, such as `Jon Ossoff won with 59.03%`, or an empty text for a race that is not called. */
function raceText(entry: RaceEntry | undefined): string {
	const winner = raceWon(entry)

	if (winner === undefined) return ''

	// A state can count no votes for a race with one candidate.
	const share = winner.votes === 0 ? '' : ` with ${winner.percent.toFixed(SHARE_DIGITS)}%`

	return `${winner.name} won${share}`
}

/**
 * The result of an office in a state: the winner of its one race, or the
 * called seats of its districts. An office with no called race gives an empty
 * text.
 */
export function officeOutcome(result: PreviewResult, state: UsState): string {
	const own = result.entries.filter((entry) => entry.state.key === state.key)

	if (own.length === 1) return raceWon(own[0])?.name ?? ''

	return seatsText(
		delegationSeats(delegation(own.map((entry) => entry.candidates)), result.national.parties),
	)
}

/** The offices whose seats decide the control of a chamber, such as the Senate. */
export function chambers<T extends PreviewResult>(results: readonly T[]): T[] {
	return results.filter((result) => result.contest.majority !== undefined)
}

/** Each office with its result, such as `Senate: Jon Ossoff. Governor: Keisha Lance Bottoms.` */
function officesText<T extends PreviewResult>(
	results: readonly T[],
	outcome: (result: T) => string,
): string {
	return results
		.map((result) => ({ label: result.contest.label, text: outcome(result) }))
		.filter(({ text }) => text !== '')
		.map(({ label, text }) => sentence(`${label}: ${text}`))
		.join(' ')
}

/** The called result of a scope as text, or an empty text for none. */
function outcomeText(results: readonly PreviewResult[], scope: PreviewScope): string {
	const { state, contest } = scope

	const result = results.find((held) => held.contest.slug === contest?.slug)

	const partySeats = (held: PreviewResult) => seatsText(held.national.parties)

	if (state === null) {
		return result === undefined
			? officesText(chambers(results), partySeats)
			: sentence(partySeats(result))
	}

	if (result === undefined) return officesText(results, (held) => officeOutcome(held, state))

	const [race, ...others] = scopeEntries(results, scope)

	return sentence(others.length === 0 ? raceText(race) : officeOutcome(result, state))
}

/** The description of a preview: the called result of its scope, or what the app shows. */
export function previewDescription(results: readonly PreviewResult[], scope: PreviewScope): string {
	return outcomeText(results, scope) || APP_DESCRIPTION
}
