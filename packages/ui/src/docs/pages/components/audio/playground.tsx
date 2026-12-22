import { Audio } from 'ui/audio'
import story from '../highlight/the-hare-and-the-tortoise.m4a?url'

export default function AudioPlayground() {
	return <Audio src={story} />
}
