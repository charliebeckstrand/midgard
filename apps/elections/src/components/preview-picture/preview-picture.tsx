import type { ReactNode } from 'react'
import type { Election } from '../../elections/registry'
import type { UsState } from '../../elections/us-states'
import type { ContestResult } from '../../server/results'
import type { ShapePaths } from '../../server/shape-paths'
import type { Candidate, PartySeats } from '../../types'
import { chambers, officeOutcome, partyNoun } from '../../utilities/preview'
import { SHARE_DIGITS, surname } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { partyInk } from './ink'
import { PictureMap } from './picture-map'
import { SeatArc } from './seat-arc'

/**
 * The pictures of the link previews, which `ImageResponse` draws. It has no
 * stylesheet and no `ui`, so a picture takes its classes from `tw`. Each
 * element with more than one child is a flex box, because `ImageResponse` has
 * no other layout.
 */

/** The height of the box of each map, in px. */
const MAP_HEIGHT = 500

/** The width of the box of the map of a state, in px. */
export const STATE_MAP_WIDTH = 430

/** The width of the box of the map of the nation, in px. */
export const NATION_MAP_WIDTH = 740

/** The white ground of a picture, and its inset. */
function Frame({ children }: { children: ReactNode }) {
	return <div tw="flex flex-col w-full h-full bg-white text-zinc-900 p-14">{children}</div>
}

/** A picture of two columns: the words, then the map. */
function SplitFrame({
	title,
	map,
	children,
}: {
	title: string
	map: ReactNode
	children: ReactNode
}) {
	return (
		<Frame>
			<div tw="flex w-full h-full items-center justify-between">
				<div tw="flex flex-col flex-1 pr-14">
					<div tw="flex text-6xl">{title}</div>

					{children}
				</div>

				{map}
			</div>
		</Frame>
	)
}

/** The seats of each party as large counts, one over the other. */
function SeatCounts({ parties }: { parties: readonly PartySeats[] }) {
	return (
		<div tw="flex flex-col">
			{parties.map((party) => (
				<div key={party.party} tw="flex flex-col mt-6">
					<div tw={`flex text-8xl leading-none ${partyInk(party.slot).text}`}>{party.seats}</div>

					<div tw="flex text-4xl text-zinc-500">{partyNoun(party)}</div>
				</div>
			))}
		</div>
	)
}

/** Props for {@link ElectionPicture}. */
export type ElectionPictureProps = {
	election: Election
	results: readonly ContestResult[]
}

/** The seats of each chamber of an election as an arc, with the seats of the blue side and the red side. */
export function ElectionPicture({ election, results }: ElectionPictureProps) {
	return (
		<Frame>
			<div tw="flex text-6xl">{`${election.year} ${election.name}`}</div>

			<div tw="flex justify-between mt-10">
				{chambers(results).map(({ contest, national }) => (
					<div key={contest.slug} tw="flex flex-col items-center">
						<div tw="flex text-5xl mb-6">{contest.label}</div>

						<SeatArc contest={contest} parties={national.parties} />

						<div tw="flex justify-between w-full mt-4">
							{(['blue', 'red'] as const).map((slot) => (
								<div key={slot} tw={`flex text-8xl leading-none ${partyInk(slot).text}`}>
									{national.parties.find((party) => party.slot === slot)?.seats ?? 0}
								</div>
							))}
						</div>
					</div>
				))}
			</div>
		</Frame>
	)
}

/** Props for {@link OfficePicture}. */
export type OfficePictureProps = {
	title: string
	parties: readonly PartySeats[]
	shapes: ShapePaths
	winners: ReadonlyMap<string, string | null>
	/** The width of the box of the map, in px. */
	mapWidth: number
}

/** The seats of an office beside a map: of the nation, or of a state with many districts. */
export function OfficePicture({ title, parties, shapes, winners, mapWidth }: OfficePictureProps) {
	return (
		<SplitFrame
			title={title}
			map={<PictureMap shapes={shapes} winners={winners} width={mapWidth} height={MAP_HEIGHT} />}
		>
			<SeatCounts parties={parties} />
		</SplitFrame>
	)
}

/** One leader of a race: the surname, and the share with its bar once the race is called. */
function LeaderRow({ candidate, called }: { candidate: Candidate; called: boolean }) {
	const { text, fill } = partyInk(candidate.slot)

	return (
		<div tw="flex flex-col mt-10">
			<div tw="flex justify-between text-5xl">
				<div tw={`flex ${called ? '' : text}`}>{surname(candidate.name)}</div>

				{called && <div tw="flex">{`${candidate.percent.toFixed(SHARE_DIGITS)}%`}</div>}
			</div>

			{called && (
				<div tw="flex h-5 mt-3 rounded-full bg-zinc-100">
					<div tw={`flex h-5 rounded-full ${fill}`} style={{ width: `${candidate.percent}%` }} />
				</div>
			)}
		</div>
	)
}

/** Props for {@link RacePicture}. */
export type RacePictureProps = {
	title: string
	entry: RaceEntry
	shapes: ShapePaths
	winners: ReadonlyMap<string, string | null>
}

/** The two leaders of a race beside the counties of its state. */
export function RacePicture({ title, entry, shapes, winners }: RacePictureProps) {
	return (
		<SplitFrame
			title={title}
			map={
				<PictureMap shapes={shapes} winners={winners} width={STATE_MAP_WIDTH} height={MAP_HEIGHT} />
			}
		>
			{entry.candidates.slice(0, 2).map((candidate) => (
				<LeaderRow key={candidate.name} candidate={candidate} called={entry.called} />
			))}
		</SplitFrame>
	)
}

/** Props for {@link StatePicture}. */
export type StatePictureProps = {
	state: UsState
	/** The results of the offices with a race in the state. */
	results: readonly ContestResult[]
	shapes: ShapePaths
}

/** Each office of a state with its called result, beside the shape of the state. */
export function StatePicture({ state, results, shapes }: StatePictureProps) {
	const offices = results.map((result) => ({
		contest: result.contest,
		outcome: officeOutcome(result, state) || 'Not called',
	}))

	return (
		<SplitFrame
			title={state.name}
			map={
				<PictureMap
					shapes={shapes}
					winners={new Map([...shapes.paths.keys()].map((fips) => [fips, null]))}
					width={STATE_MAP_WIDTH}
					height={MAP_HEIGHT}
				/>
			}
		>
			{offices.map(({ contest, outcome }) => (
				<div key={contest.slug} tw="flex flex-col mt-7">
					<div tw="flex text-3xl text-zinc-500">{contest.label}</div>

					<div tw="flex text-4xl">{outcome}</div>
				</div>
			))}
		</SplitFrame>
	)
}
