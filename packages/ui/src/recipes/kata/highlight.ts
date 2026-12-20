import { kasane, sen } from '../kiso'

const { rounded } = kasane
const { forced } = sen

// The lit word moves through the text as the audio plays, so its fill must
// catch the eye. It is stronger than the wash of a search match. The lit word
// sets its own ink, so it keeps AA whatever the tone of the text around it
// (`highlight-contrast.test.ts`). The fill is a background with no box
// metrics, so no glyph moves when the word lights. Forced colors remove the
// fill, so the word paints the `Mark` pair.
export const k = {
	/**
	 * A word inside a `Highlight`, which a press moves the media to. Its padding
	 * makes the hit area larger: on each side into the space between two words,
	 * and above and below into the gap between two lines. A negative margin
	 * takes the padding back, so no glyph moves. The padding above and below is
	 * half the gap between two lines of body text, so the hit areas of two lines
	 * meet and do not cover the glyphs of the other line.
	 */
	word: 'cursor-pointer -mx-1 px-1 py-0.5',
	/** The lit word. */
	lit: [
		// The fill stays on the glyphs, not on the padding of the hit area. The
		// corner of the fill is the corner of the box less the padding.
		'bg-clip-content',
		rounded.lg,
		'bg-amber-300 text-zinc-950',
		'dark:bg-amber-400 dark:text-zinc-950',
		forced.highlight,
	],
} as const
