import { sen } from '../kiso'

const { forced } = sen

// The lit word moves through the text as the audio plays, so its fill must
// catch the eye. It is stronger than the wash of a search match. The lit word
// sets its own ink, so it keeps AA whatever the tone of the text around it
// (`highlight-contrast.test.ts`). Forced colors remove the fill, so the word
// paints the `Mark` pair.
//
// The fill reaches past the word on each side. It is a `::before` behind the
// text, not a background with padding, for two reasons. The box of the word
// does not change, so no glyph moves. The fill paints under each glyph of the
// part, so it does not hide a quote or a bracket next to the word.
export const k = {
	/** The part. It isolates its layers, so the fill of a word paints under its text and over the page. */
	text: 'isolate',
	/** The lit word. */
	lit: [
		'relative text-zinc-950',
		'before:absolute before:-inset-x-[0.15em] before:inset-y-0 before:-z-10 before:rounded-sm',
		'before:bg-amber-300 dark:before:bg-amber-400',
		forced.highlight,
	],
} as const
