import { Pause, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Heading } from 'ui/heading'
import { Highlight, HighlightSpeech, HighlightText } from 'ui/highlight'
import { IconButton } from 'ui/icon-button'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

// The speech of the browser reads the text, and lights each word that its
// engine reports. Thus the text needs no audio and no word times.
export default function Speech() {
	const [speech] = useState(() => new HighlightSpeech({ lang: 'en' }))

	const [paused, setPaused] = useState(true)

	useEffect(() => {
		const read = () => setPaused(speech.paused)

		speech.addEventListener('play', read)

		speech.addEventListener('pause', read)

		return () => {
			speech.removeEventListener('play', read)

			speech.removeEventListener('pause', read)
		}
	}, [speech])

	return (
		<Stack gap="md">
			<Highlight speech={speech}>
				<Stack gap="sm">
					<Heading level={3}>
						<HighlightText text="The fox and the grapes" />
					</Heading>
					<Text>
						<HighlightText text="A hungry fox saw some grapes on a high vine. He jumped and jumped, but he could not reach them." />
					</Text>
					<Text>
						<HighlightText text="At last he walked away and said, “Those grapes are sour anyway.”" />
					</Text>
				</Stack>
			</Highlight>
			<IconButton
				aria-label="Read aloud"
				icon={Play}
				pressedIcon={Pause}
				pressed={!paused}
				onPressedChange={(play) => (play ? speech.play() : speech.pause())}
			/>
		</Stack>
	)
}
