import { iro, kasane, sen } from '../kiso'

const { rounded } = kasane
const { forced } = sen

// A lit word takes the wash of a search match, as a Grid cell and a JsonTree
// row mark one, so a lit word reads the same as a found word. The wash is a
// background with no box metrics, so the text does not move when the word
// lights. Forced colors remove the wash, so the word paints the `Mark` pair.
export const k = {
	/** Each word. The corners round the wash of a lit word. */
	word: rounded.sm,
	/** The lit word. */
	lit: [...iro.match, forced.highlight],
} as const
