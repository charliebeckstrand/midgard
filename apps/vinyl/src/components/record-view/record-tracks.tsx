'use client'

import { useMediaQuery } from 'ui/hooks'
import { Columns } from 'ui/structure/columns'
import type { Track } from '../../types'
import { longestLength } from '../../utilities/pressing-text'
import { CoverTracks } from './cover-tracks'
import { TrackRow, trackKey } from './track-row'

/**
 * The tracks of a record. On a wide screen, they line up with the cover beside
 * them. On a smaller one, each one shows, and a tablet has them in two columns.
 */
export function RecordTracks({ tracks }: { tracks: readonly Track[] }) {
	const isWide = useMediaQuery('(min-width: 64rem)')

	const longest = longestLength(tracks)

	if (isWide) return <CoverTracks tracks={tracks} longest={longest} />

	return (
		// The browser fills one column and then the next, which cells of a grid cannot do. The unit gives the gap.
		<Columns gap="xl" className="block md:columns-2">
			<ol className="*:break-inside-avoid">
				{tracks.map((track) => (
					<TrackRow key={trackKey(track)} track={track} longest={longest} />
				))}
			</ol>
		</Columns>
	)
}
