/** Where the app gets the data of a country, and what that data does not hold. */
export type CountrySource = {
	/** The source of the shapes of the maps, for the footer. The words before its name are not in the link. */
	maps: { before: string; name: string; href: string }
	/**
	 * Whether civicAPI gives the time of the polls and of the call of a race.
	 * With no times, the screens leave out each part that shows one.
	 */
	times: boolean
}

const SOURCES: Readonly<Record<string, CountrySource>> = {
	// civicAPI serves the municipalities with the codes of the IBGE.
	br: {
		maps: { before: 'Maps from', name: 'civicAPI', href: 'https://civicapi.org' },
		times: false,
	},
	// The cartographic boundary files, the source of the maps of `us-atlas`.
	us: {
		maps: {
			before: 'Maps from the',
			name: 'US Census Bureau',
			href: 'https://www.census.gov/geographies/mapping-files/time-series/geo/carto-boundary-file.html',
		},
		times: true,
	},
}

/** The sources of a country. A country of an election must have them, so a code with none throws. */
export function countrySource(country: string): CountrySource {
	const found = SOURCES[country]

	if (found === undefined) throw new Error(`The country ${country} has no sources.`)

	return found
}
