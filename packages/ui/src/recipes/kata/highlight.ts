import { kasane, sen } from '../kiso'

const { rounded } = kasane
const { forced } = sen

// The lit word moves through the text as the audio plays, so its fill must
// catch the eye. It is stronger than the wash of a search match. The fill
// reaches past the word on each side. The padding and the negative margin have
// the same size and cancel, so the text does not move when the word lights.
// The lit word sets its own ink, so it keeps AA whatever the tone of the text
// around it (`highlight-contrast.test.ts`). Forced colors remove the fill, so
// the word paints the `Mark` pair.
export const k = {
	/** Each word. The corners round the fill of a lit word. */
	word: rounded.sm,
	/** The lit word. */
	lit: [
		'-mx-[0.15em] px-[0.15em]',
		'bg-amber-300 text-zinc-950',
		'dark:bg-amber-400 dark:text-zinc-950',
		forced.highlight,
	],
} as const
