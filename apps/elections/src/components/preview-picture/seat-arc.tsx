import type { Contest } from '../../elections/registry'
import type { PartySeats } from '../../types'
import { seatGroups } from '../../utilities/results'
import { partyInk } from './ink'

/** The radius of the arc, in the units of its box. */
const RADIUS = 200

/** The width of the band of the arc, in the units of its box. */
const BAND = 52

/** Half of the box: the radius and the outer half of the band. */
const CENTER = RADIUS + BAND / 2

/** The point of the arc at a share of its length, from the start side. */
function arcPoint(share: number): string {
	const angle = Math.PI * (1 - share)

	return `${CENTER + RADIUS * Math.cos(angle)} ${CENTER - RADIUS * Math.sin(angle)}`
}

/**
 * The seats of a chamber as an arc: the seats of each party in the order of
 * the seat chart of the app, with the seats that are not called in gray.
 */
export function SeatArc({
	contest,
	parties,
}: {
	contest: Contest
	parties: readonly PartySeats[]
}) {
	const groups = seatGroups(contest, parties)

	const total = groups.reduce((sum, group) => sum + group.seats, 0)

	const arcs = groups.map((group, index) => {
		const before = groups.slice(0, index).reduce((sum, held) => sum + held.seats, 0)

		return {
			...group,
			path: `M${arcPoint(before / total)}A${RADIUS} ${RADIUS} 0 0 1 ${arcPoint((before + group.seats) / total)}`,
		}
	})

	return (
		<div tw="flex relative" style={{ width: CENTER * 2, height: CENTER }}>
			{arcs.map(({ label, slot, hollow, path }) => (
				<div key={label} tw={`flex absolute ${partyInk(slot).text}`}>
					<svg
						aria-hidden="true"
						width={CENTER * 2}
						height={CENTER}
						viewBox={`0 0 ${CENTER * 2} ${CENTER}`}
					>
						<path
							d={path}
							fill="none"
							stroke="currentColor"
							strokeOpacity={hollow ? 0.4 : undefined}
							strokeWidth={BAND}
						/>
					</svg>
				</div>
			))}
		</div>
	)
}
