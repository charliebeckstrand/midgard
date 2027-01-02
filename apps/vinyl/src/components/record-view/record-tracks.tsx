import { cn } from 'ui/core'
import { longestLength } from '../../utilities/pressing-text'
import type { RecordSide } from '../../utilities/record-sides'
import { SECTION, SectionHeading } from './section-heading'
import { TrackRow } from './track-row'

/**
 * The tracks of one record in playing order, side by side with the same space for each length.
 * They fade in. Beside the sleeve they also slide in from the end, which is the way that the
 * album moves.
 */
export function RecordTracks({ sides }: { sides: readonly RecordSide[] }) {
	const longest = longestLength(sides.flatMap(({ tracks }) => tracks))

	return sides.map(({ name, tracks }) => (
		<div
			key={name ?? ''}
			className={cn(SECTION, 'motion-safe:animate-tracks-in lightbox-beside:[--slide-x:1rem]')}
		>
			{name && <SectionHeading as="h4">Side {name}</SectionHeading>}

			<ol aria-label={name ? `Side ${name}` : 'Tracks'}>
				{tracks.map((track) => (
					<TrackRow key={`${track.position} ${track.title}`} track={track} longest={longest} />
				))}
			</ol>
		</div>
	))
}
