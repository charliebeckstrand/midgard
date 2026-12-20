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
	/** The time, in seconds from the start of the media, at which the word ends. */
	end: number
}
