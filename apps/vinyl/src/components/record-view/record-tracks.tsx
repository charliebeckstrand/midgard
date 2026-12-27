import { Heading } from 'ui/heading'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Track } from '../../types'
import { formatLength } from '../../utilities/pressing-text'

/** The tracks of a record, each with the position that the label prints, and its length. */
export function RecordTracks({ tracks }: { tracks: readonly Track[] }) {
	return (
		<Stack gap="md">
			<Heading level={3} className="text-base/6">
				Tracks
			</Heading>

			<ol>
				{tracks.map((track) => (
					<li key={`${track.position} ${track.title}`} className="py-1">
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
				))}
			</ol>
		</Stack>
	)
}
