const countryNames = new Intl.DisplayNames('en', { type: 'region' })

/** The regions that Discogs names by letters. It names each other country in words. */
const LETTERS: Readonly<Record<string, string>> = { US: 'US', GB: 'UK' }

/** The country of the reader in the words of Discogs, such as `US` or `Germany`, from the language of the browser. */
export function readerCountry(): string | undefined {
	// A language such as `en` names no region, so its most likely one stands in.
	const { region } = new Intl.Locale(navigator.language).maximize()

	return region && (LETTERS[region] ?? countryNames.of(region))
}
