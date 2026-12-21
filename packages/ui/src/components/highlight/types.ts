/**
 * One word of the audio that a {@link Highlight} follows, with the time span in
 * which the audio speaks it. A speech-to-text or a forced-alignment service
 * gives a list of these, one for each word.
 */
export type HighlightWord = {
	/** The word as the audio speaks it. Case, accents, and punctuation do not have to agree with the text. */
	text: string
	/** The time, in seconds from the start of the media, at which the word starts. */
	start: number
	/**
	 * The time, in seconds from the start of the media, at which the word ends.
	 * In a pause before the next word, the word stays lit. After the end of the
	 * last word, no word is lit.
	 */
	end: number
}

/**
 * The media that a {@link Highlight} follows: an `<audio>` or `<video>`
 * element, or the playback of an `Audio`. It reads the time and the play
 * state, moves the time, plays, pauses, and listens to the media events.
 */
export type HighlightMedia = EventTarget & {
	/** The time of the media, in seconds. A set moves the media. */
	currentTime: number
	/** Whether the media is paused. */
	readonly paused: boolean
	/** Plays the media. */
	play(): Promise<void>
	/** Pauses the media. */
	pause(): void
}
