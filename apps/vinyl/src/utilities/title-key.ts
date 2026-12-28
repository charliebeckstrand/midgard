import { foldText } from 'ui/core'

/**
 * A title or a name with only its letters and digits, to compare two that a
 * person wrote in two catalogs, such as `What's Going On` and `What’s Going On`,
 * or `Simon & Garfunkel` and `Simon And Garfunkel`.
 */
export function titleKey(text: string): string {
	return foldText(text)
		.replaceAll('&', ' and ')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
}
