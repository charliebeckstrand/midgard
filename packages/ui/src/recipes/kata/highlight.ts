import { sen } from '../kiso'

const { forced } = sen

// The lit word moves through the text as the audio plays, so its fill must
// catch the eye. It is stronger than the wash of a search match. The lit word
// sets its own ink, so it keeps AA whatever the tone of the text around it
// (`highlight-contrast.test.ts`). Forced colors remove the fill, so the word
// paints the `Mark` pair.
//
// The fill reaches past the word on each side. It is a `::before` in the
// negative layer of the Highlight, not a background with padding, for two
// reasons. The box of the word does not change, so no glyph moves. The fill
// paints under each glyph of the Highlight, so it does not hide a quote or a
// bracket next to the word.
export const k = {
	/** The Highlight. It isolates its layers, so a fill paints under its text and over the page. */
	root: 'isolate',
	/** The lit word. */
	lit: ['text-zinc-950', forced.highlight],
	/**
	 * The fill of the lit word. One `::before` spans each line of its box, so
	 * each run of a word up to a hyphen, where a line can break, takes its own
	 * fill. A word that breaks with no hyphen, as `overflow-wrap` breaks a word
	 * wider than its line, keeps one fill over both lines.
	 */
	fill: [
		'relative',
		'before:absolute before:-inset-x-[0.15em] before:inset-y-0 before:-z-10 before:rounded-sm',
		'before:bg-amber-300 dark:before:bg-amber-400',
	],
} as const
