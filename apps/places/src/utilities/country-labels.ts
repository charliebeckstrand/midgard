/**
 * The label of each country that a reader knows by another name than the atlas
 * gives, by its atlas name. `world-atlas` abbreviates "S. Sudan", keeps the old
 * name "Macedonia", and writes "United States of America".
 *
 * The atlas name stays the key of the groupings, the views, and the address, so
 * a link holds when a label changes.
 */
const COUNTRY_LABELS: ReadonlyMap<string, string> = new Map([
	['Antigua and Barb.', 'Antigua and Barbuda'],
	['Ashmore and Cartier Is.', 'Ashmore and Cartier Islands'],
	['Bosnia and Herz.', 'Bosnia and Herzegovina'],
	['Br. Indian Ocean Ter.', 'British Indian Ocean Territory'],
	['British Virgin Is.', 'British Virgin Islands'],
	['Cayman Is.', 'Cayman Islands'],
	['Central African Rep.', 'Central African Republic'],
	['Congo', 'Republic of the Congo'],
	['Cook Is.', 'Cook Islands'],
	['Dem. Rep. Congo', 'Democratic Republic of the Congo'],
	['Dominican Rep.', 'Dominican Republic'],
	['Eq. Guinea', 'Equatorial Guinea'],
	['Faeroe Is.', 'Faroe Islands'],
	['Falkland Is.', 'Falkland Islands'],
	['Fr. Polynesia', 'French Polynesia'],
	['Fr. S. Antarctic Lands', 'French Southern and Antarctic Lands'],
	['Heard I. and McDonald Is.', 'Heard Island and McDonald Islands'],
	['Indian Ocean Ter.', 'Australian Indian Ocean Territories'],
	['Macedonia', 'North Macedonia'],
	['Marshall Is.', 'Marshall Islands'],
	['N. Cyprus', 'Northern Cyprus'],
	['Pitcairn Is.', 'Pitcairn Islands'],
	['S. Geo. and the Is.', 'South Georgia and the South Sandwich Islands'],
	['S. Sudan', 'South Sudan'],
	['Solomon Is.', 'Solomon Islands'],
	['St-Barthélemy', 'Saint Barthélemy'],
	['St-Martin', 'Saint Martin'],
	['St. Kitts and Nevis', 'Saint Kitts and Nevis'],
	['St. Pierre and Miquelon', 'Saint Pierre and Miquelon'],
	['St. Vin. and Gren.', 'Saint Vincent and the Grenadines'],
	['São Tomé and Principe', 'São Tomé and Príncipe'],
	['Turks and Caicos Is.', 'Turks and Caicos Islands'],
	['United States of America', 'United States'],
	['Vatican', 'Vatican City'],
	['W. Sahara', 'Western Sahara'],
	['Wallis and Futuna Is.', 'Wallis and Futuna Islands'],
	['eSwatini', 'Eswatini'],
])

/**
 * What the app calls the region `name` of an atlas. A name with no label of its
 * own, such as each state, is its own label.
 */
export function countryLabel(name: string): string {
	return COUNTRY_LABELS.get(name) ?? name
}

/** Compares two atlas names by their labels, for a list in the order that the reader sees. */
export function compareLabels(a: string, b: string): number {
	return countryLabel(a).localeCompare(countryLabel(b))
}
