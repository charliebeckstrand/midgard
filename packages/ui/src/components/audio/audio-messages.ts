import { defineMessages } from '../../primitives/intl/intl-messages'
import type { MessageSet } from '../../primitives/intl/types'

type AudioValues = {
	player: Record<never, never>
	play: Record<never, never>
	seek: Record<never, never>
	position: { time: string; duration: string }
	loadFailed: Record<never, never>
}

/**
 * The messages of the audio player: the names of its group, its play button,
 * and its seek bar, the value text of the seek bar, and the failure of a load.
 *
 * @internal
 */
export const audioMessages: MessageSet<AudioValues> = defineMessages<AudioValues>({
	player: {
		id: 'ui.audio.player',
		defaultMessage: 'Audio player',
		description: 'The name of the group of controls that plays an audio.',
	},
	play: {
		id: 'ui.audio.play',
		defaultMessage: 'Play',
		description: 'The name of a toggle button that plays the audio while it is pressed.',
	},
	seek: {
		id: 'ui.audio.seek',
		defaultMessage: 'Seek',
		description: 'The name of a slider that moves the audio to a time.',
	},
	position: {
		id: 'ui.audio.position',
		defaultMessage: '{time} of {duration}',
		description:
			'The value text of the seek slider. The time and the length of the audio are clock times, such as 0:42 and 1:30.',
	},
	loadFailed: {
		id: 'ui.audio.loadFailed',
		defaultMessage: "Couldn't load this audio",
		description: 'The message in the place of the time when the audio file did not load.',
	},
})
