import { useRef, useState } from 'react'
import { Button } from 'ui/button'
import { Heading } from 'ui/heading'
import type { HighlightProps } from 'ui/highlight'
import { Highlight, HighlightText } from 'ui/highlight'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import story from './the-hare-and-the-tortoise.m4a?url'
import { words } from './words.ts'

export default function HighlightPlayground(props: HighlightProps) {
	const media = useRef<HTMLAudioElement>(null)

	const [playing, setPlaying] = useState(false)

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
			<div>
				<Button
					onClick={() => {
						const audio = media.current

						if (!audio) return

						if (audio.paused) void audio.play()
						else audio.pause()
					}}
				>
					{playing ? 'Pause' : 'Play'}
				</Button>
			</div>
			<audio
				ref={media}
				src={story}
				preload="metadata"
				onPlay={() => setPlaying(true)}
				onPause={() => setPlaying(false)}
			>
				<track kind="captions" />
			</audio>
		</Stack>
	)
}
