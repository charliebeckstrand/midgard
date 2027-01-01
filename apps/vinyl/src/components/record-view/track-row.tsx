import type { CSSProperties } from 'react'
import { cn } from 'ui/core'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import type { Track } from '../../types'
import { formatLength } from '../../utilities/pressing-text'

/** The key of a track in a list. */
export const trackKey = (track: Track) => `${track.position} ${track.title}`

/** Props for {@link TrackRow}. */
type TrackRowProps = {
	track: Track
	/** The longest length of the list, from `longestLength`. With none, the list has no column of lengths. */
	longest: string | undefined
	className?: string
	style?: CSSProperties
}

/**
 * One track, with the position that the label prints, and its length. The place of
 * the length is as wide as the longest one of the list, also when this track has
 * none. So each title of the list wraps at the same edge.
 */
export function TrackRow({ track, longest, className, style }: TrackRowProps) {
	return (
		<li style={style} className={cn('py-1', className)}>
			<Flex gap="md" align="baseline">
				<Text as="span" tone="muted" className="min-w-6 shrink-0 tabular-nums">
					{track.position}
				</Text>

				<Text as="span" className="wrap-break-word min-w-0 grow">
					{track.title}
				</Text>

				{longest !== undefined && (
					<Text
						as="span"
						tone="muted"
						data-longest={longest}
						// The hidden copy of the longest length gives the width, and takes no height.
						className="shrink-0 text-right tabular-nums after:invisible after:block after:h-0 after:overflow-clip after:content-[attr(data-longest)]"
					>
						{track.seconds !== undefined && formatLength(track.seconds)}
					</Text>
				)}
			</Flex>
		</li>
	)
}
