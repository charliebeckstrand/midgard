/** The region of the reader, such as `US`, from the language of the browser. */
export function readerRegion(): string | undefined {
	// A language such as `en` names no region, so its most likely one stands in.
	return new Intl.Locale(navigator.language).maximize().region
}
