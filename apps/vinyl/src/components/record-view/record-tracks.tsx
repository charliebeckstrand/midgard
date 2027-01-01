import type { Track } from '../../types'
import { longestLength } from '../../utilities/pressing-text'
import { TrackRow, trackKey } from './track-row'

/** Each track in playing order, with the same space for each length. */
export function RecordTracks({ tracks }: { tracks: readonly Track[] }) {
	const longest = longestLength(tracks)
	return (
		<ol aria-label="Tracks">
			{tracks.map((track) => (
				<TrackRow
					key={trackKey(track)}
					track={track}
					longest={longest}
					className="border-t border-white/15 py-2.5"
				/>
			))}
		</ol>
	)
}
