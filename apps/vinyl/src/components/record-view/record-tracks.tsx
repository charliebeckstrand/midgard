import type { CSSProperties } from 'react'
import { Text } from 'ui/text'
import { longestLength } from '../../utilities/pressing-text'
import type { RecordSide } from '../../utilities/record-sides'
import { TrackRow, trackKey } from './track-row'

/** The last row that waits for the row before it. The rows after it come in with it. */
const LAST_WAIT = 14

/** The place of a row in the order that the rows come in. */
const rowStyle = (row: number) => ({ '--row': Math.min(row, LAST_WAIT) }) as CSSProperties

/** The tracks of one record in playing order, side by side with the same space for each length. */
export function RecordTracks({ sides }: { sides: readonly RecordSide[] }) {
	const longest = longestLength(sides.flatMap(({ tracks }) => tracks))

	return sides.map(({ name, tracks }, index) => {
		// The heading of a side is a row too.
		const before = sides.slice(0, index).reduce((rows, side) => rows + side.tracks.length + 1, 0)

		return (
			<div key={name ?? ''} className="not-first:pt-4">
				{name && (
					<Text
						as="h4"
						size="md"
						tone="muted"
						style={rowStyle(before)}
						className="pb-1.5 font-medium motion-safe:animate-row-in"
					>
						Side {name}
					</Text>
				)}

				<ol aria-label={name ? `Side ${name}` : 'Tracks'}>
					{tracks.map((track, place) => (
						<TrackRow
							key={trackKey(track)}
							track={track}
							longest={longest}
							style={rowStyle(before + 1 + place)}
							className="not-first:border-t border-white/10 py-2.5 motion-safe:animate-row-in"
						/>
					))}
				</ol>
			</div>
		)
	})
}
