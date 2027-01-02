import { Text } from 'ui/text'
import { longestLength } from '../../utilities/pressing-text'
import type { RecordSide } from '../../utilities/record-sides'
import { TrackRow } from './track-row'

/**
 * The tracks of one record in playing order, side by side with the same space for each length.
 * They fade in. Beside the sleeve they also slide in from the end, which is the way that the
 * album moves. On a phone the album moves up or down, and takes them with it.
 */
export function RecordTracks({ sides }: { sides: readonly RecordSide[] }) {
	const longest = longestLength(sides.flatMap(({ tracks }) => tracks))

	return sides.map(({ name, tracks }) => (
		<div
			key={name ?? ''}
			className="not-first:pt-4 motion-safe:animate-tracks-in lightbox-beside:[--slide-x:1rem]"
		>
			{name && (
				<Text as="h4" size="md" tone="muted" className="pb-1.5 font-medium">
					Side {name}
				</Text>
			)}

			<ol aria-label={name ? `Side ${name}` : 'Tracks'}>
				{tracks.map((track) => (
					<TrackRow key={`${track.position} ${track.title}`} track={track} longest={longest} />
				))}
			</ol>
		</div>
	))
}
