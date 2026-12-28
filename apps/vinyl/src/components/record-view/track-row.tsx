import { cn } from 'ui/core'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import type { Track } from '../../types'
import { formatLength } from '../../utilities/pressing-text'

/** The key of a track in a list. */
export const trackKey = (track: Track) => `${track.position} ${track.title}`

/** One track, with the position that the label prints, and its length. */
export function TrackRow({ track, className }: { track: Track; className?: string }) {
	return (
		<li className={cn('py-1', className)}>
			<Flex gap="md" align="baseline">
				<Text as="span" tone="muted" className="min-w-6 shrink-0 tabular-nums">
					{track.position}
				</Text>

				<Text as="span" className="min-w-0 grow">
					{track.title}
				</Text>

				{track.seconds === undefined ? null : (
					<Text as="span" tone="muted" className="shrink-0 tabular-nums">
						{formatLength(track.seconds)}
					</Text>
				)}
			</Flex>
		</li>
	)
}
