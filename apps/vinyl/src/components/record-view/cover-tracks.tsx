'use client'

import { Collapse, CollapsePanel } from 'ui/collapse'
import { cn } from 'ui/core'
import type { Track } from '../../types'
import { MoreToggle } from './more-toggle'
import { TrackRow, trackKey } from './track-row'
import { useFittingRows } from './use-fitting-rows'

/**
 * The fewest tracks that spread over the height of the cover when each one fits.
 * The gaps of a shorter list, such as that of a single, would be too large.
 */
const MIN_SPREAD = 5

/** Props for {@link CoverTracks}. */
type CoverTracksProps = {
	tracks: readonly Track[]
	/** The longest length of the tracks, from `longestLength`. */
	longest: string | undefined
}

/**
 * The tracks beside the cover. Their last line ends at the bottom of the cover,
 * and equal gaps take the room between them. When two or more do not fit, "Show more" has the
 * last line, and it opens them under the others. When only the last one does not fit, it goes
 * past the cover.
 *
 * The cover is a square as wide as this column, so its height is `100cqw`. The
 * heading over the list takes `--spacing(9)` of it.
 */
export function CoverTracks({ tracks, longest }: CoverTracksProps) {
	const { list, count } = useFittingRows(tracks.length)

	const more = count < tracks.length

	return (
		<Collapse>
			<ol
				ref={list}
				className={cn(
					// The list is higher when a first title is too high for the room, or when only the last track does not fit.
					'relative flex min-h-[calc(100cqw-(--spacing(8)))] flex-col overflow-clip',
					(more || tracks.length >= MIN_SPREAD) && 'justify-between',
					// The button is over the padding.
					more ? '-mb-8 pb-8' : '-mb-1',
				)}
			>
				{tracks.map((track, index) => (
					<TrackRow
						key={trackKey(track)}
						track={track}
						longest={longest}
						// A row that does not fit keeps its height for the next measure.
						className={index < count ? 'shrink-0' : 'invisible absolute inset-x-0'}
					/>
				))}
			</ol>

			{more && (
				// The list is positioned, so its padding would take the presses of a button that is not.
				<div className="relative">
					<CollapsePanel>
						<ol start={count + 1}>
							{tracks.slice(count).map((track) => (
								<TrackRow key={trackKey(track)} track={track} longest={longest} />
							))}
						</ol>
					</CollapsePanel>

					<MoreToggle className="mt-1" />
				</div>
			)}
		</Collapse>
	)
}
