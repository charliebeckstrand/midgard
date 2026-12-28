'use client'

import { useMediaQuery } from 'ui/hooks'
import type { Track } from '../../types'
import { CoverTracks } from './cover-tracks'
import { TrackRow, trackKey } from './track-row'

/** The tracks of a record. On a wide screen, they line up with the cover beside them. On a phone, each one shows. */
export function RecordTracks({ tracks }: { tracks: readonly Track[] }) {
	const isWide = useMediaQuery('(min-width: 48rem)')

	if (isWide) return <CoverTracks tracks={tracks} />

	return (
		<ol>
			{tracks.map((track) => (
				<TrackRow key={trackKey(track)} track={track} />
			))}
		</ol>
	)
}
