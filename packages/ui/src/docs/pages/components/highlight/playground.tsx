import { useRef } from 'react'
import type { AudioPlayback } from 'ui/audio'
import { Audio } from 'ui/audio'
import { Heading } from 'ui/heading'
import type { HighlightProps } from 'ui/highlight'
import { Highlight, HighlightText } from 'ui/highlight'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import story from './the-hare-and-the-tortoise.m4a?url'
import { words } from './words.ts'

export default function HighlightPlayground(
	props: Omit<HighlightProps, 'words' | 'media' | 'speech'>,
) {
	const media = useRef<AudioPlayback>(null)

	return (
		<Stack gap="md">
			<Highlight {...props} words={words} media={media}>
				<Stack gap="sm">
					<Heading level={3}>
						<HighlightText text="The hare and the tortoise" />
					</Heading>
					<Text>
						<HighlightText text="A hare once laughed at a tortoise for its short feet and slow pace. The tortoise smiled and said, “Run a race with me, and I will win.”" />
					</Text>
					<Text>
						<HighlightText text="The hare sped off and soon lay down for a nap. The tortoise kept walking, one slow step after another, and crossed the line first." />
					</Text>
				</Stack>
			</Highlight>
			<Audio ref={media} src={story} />
		</Stack>
	)
}
