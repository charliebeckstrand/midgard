/**
 * The base letter of common letters that NFD does not split: letters with a
 * stroke, the dotless i, and the final sigma. Each entry gives one letter for
 * one letter, so an offset in the folded text does not move. Thus `ß`, `æ`, and
 * `þ`, whose plain form is two letters, have no entry.
 */
const BASE_LETTERS: Readonly<Record<string, string>> = {
	ø: 'o',
	ł: 'l',
	đ: 'd',
	ħ: 'h',
	ŧ: 't',
	ı: 'i',
	ς: 'σ',
}

const UNSPLIT = new RegExp(`[${Object.keys(BASE_LETTERS).join('')}]`, 'g')

/**
 * The text in the form that a search compares: with no accents, and in lower
 * case. With it, the query "cafe" finds "Café", and "tromso" finds "Tromsø".
 *
 * @remarks The fold splits each accented letter into its base letter and its
 * marks (NFD), removes each mark, and then lowers the case. Some letters have no
 * mark to remove, so it then gives the base letter of `ø`, `ł`, `đ`, `ħ`, `ŧ`,
 * and `ı`. It gives `σ` for a final `ς`, and it keeps `ß`, `æ`, and `þ`.
 *
 * The lower case does not read the locale, so each machine folds a text the same
 * way. Fold the query and the text with this one function, so that the two match
 * in the same form.
 * A caller that also joins the runs of white space or of punctuation does that
 * after the fold.
 * @param text - The text to fold.
 * @returns The folded text.
 * @example
 *   foldText('Pão de Açúcar') // 'pao de acucar'
 */
export function foldText(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(UNSPLIT, (letter) => BASE_LETTERS[letter] as string)
}
