'use client'

import { Card } from 'ui/card'
import { Link } from 'ui/link'
import { ChartHeaderActions, SeatChart } from 'ui/modules/chart'
import { Odometer } from 'ui/odometer'
import { HeaderActions } from 'ui/primitives/header'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Swatch } from 'ui/swatch'
import { Text } from 'ui/text'
import type { CountryCode } from '../../countries/types'
import { headParties } from '../../elections/parties'
import type { Contest } from '../../elections/registry'
import type { PartySeats } from '../../types'
import { seatGroups } from '../../utilities/results'

/** Props for {@link SeatCard}. */
export type SeatCardProps = {
	/** The code of the country of the election, which gives the order of the parties. */
	country: CountryCode
	contest: Contest
	/** The seats of each party, most seats first. */
	parties: readonly PartySeats[]
	/** The national map of the office, which the title links to. */
	href: string
}

/** The sign of a change of seats, with a minus sign and not a hyphen. */
function signed(change: number): string {
	return change < 0 ? `\u2212${-change}` : `+${change}`
}

/** Props for {@link SeatCount}. */
type SeatCountProps = {
	party: PartySeats | undefined
	/** The change of the seats of the party, or `undefined` while it is not known. */
	change: number | undefined
	/** What the change is from (`Contest.before`). */
	from: string | undefined
	/**
	 * The edge of the card that the count lines up with.
	 * @defaultValue 'start'
	 */
	align?: 'start' | 'end'
}

/**
 * One large seat count under the chart, which rolls to a new count when a seat
 * is called. The change of the seats is gray, because green is a call.
 */
function SeatCount({ party, change, from, align = 'start' }: SeatCountProps) {
	if (party === undefined) return <span />

	return (
		<Flex direction="col" align={align}>
			<Flex as="span" align="baseline" gap="sm">
				<Odometer value={party.seats} className="text-3xl/9 font-semibold tabular-nums" />

				{change === undefined ? null : (
					<Text as="span" tone="muted" className="text-sm tabular-nums">
						{signed(change)}
						<span className="sr-only"> from {from}</span>
					</Text>
				)}
			</Flex>

			<Flex as="span" gap="sm" className="text-sm">
				<Swatch color={party.slot} />
				<Text as="span" tone="muted" className="text-sm">
					{party.name}
				</Text>
			</Flex>
		</Flex>
	)
}

/**
 * The balance of power of one office: a hemicycle of its seats, with a large
 * count at each end for the seats of its two head parties (`headParties`). The
 * two are the sides of the US, or the largest parties of a country with no
 * sides. The counts name their party and its color, so the chart has a legend only
 * when it holds another group of seats. Once each seat is called, a count also
 * gives its change from the earlier seats, where the registry has it. An office with a majority gets a dashed line at it. The menu of the
 * chart sits at the end of the title row.
 */
export function SeatCard({ country, contest, parties, href }: SeatCardProps) {
	const [start, end] = headParties(country, parties)

	const groups = seatGroups(country, contest, parties)

	// A party still gains seats while the count goes on, so its change shows once each seat is called.
	const complete = parties.reduce((sum, party) => sum + party.seats, 0) >= contest.seats

	const changeFor = (party: PartySeats | undefined) => {
		const before = party && contest.before?.seats[party.party]

		return complete && party && before !== undefined ? party.seats - before : undefined
	}

	const named = new Set([start?.name, end?.name])

	// One element: the chart renders it, and ChartHeaderActions in the title row
	// reads its props to draw the buttons of the chart, also before the mount.
	const chart = (
		<SeatChart
			aria-label={`${contest.label} seats`}
			groups={groups.map((group) => ({
				seats: group.seats,
				color: group.slot,
				label: group.label,
				hollow: group.hollow,
			}))}
			majority={contest.majority}
			legend={groups.every((group) => named.has(group.label)) ? false : undefined}
			contextMenu={{ button: true }}
			height={220}
		/>
	)

	return (
		<HeaderActions slotted>
			<Card>
				<Stack gap="lg">
					<Flex justify="between" gap="sm" className="min-h-9">
						<Link href={href} className="text-base/6 font-semibold hover:underline">
							{contest.plural}
						</Link>

						{/* The View data and menu buttons of the chart, side by side. */}
						<Flex gap="xs" align="center">
							<ChartHeaderActions chart={chart} />
						</Flex>
					</Flex>

					{chart}

					<Flex align="end" justify="between" gap="lg">
						<SeatCount party={start} change={changeFor(start)} from={contest.before?.from} />

						<SeatCount
							party={end}
							change={changeFor(end)}
							from={contest.before?.from}
							align="end"
						/>
					</Flex>
				</Stack>
			</Card>
		</HeaderActions>
	)
}
