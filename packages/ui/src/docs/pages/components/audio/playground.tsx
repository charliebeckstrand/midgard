import type { AudioProps } from 'ui/audio'
import { Audio } from 'ui/audio'
import story from '../highlight/the-hare-and-the-tortoise.m4a?url'

export default function AudioPlayground(props: AudioProps) {
	return (
		<Audio src={story} preload="metadata" {...props}>
			<track kind="captions" />
		</Audio>
	)
}
