import type { Region } from '../../elections/regions'
import { CIVIC_SOURCE } from '../civic-source'
import { NO_PARTY } from '../no-party'
import type { Country, Party } from '../types'

/**
 * The states and the District of Columbia, by name. The key is the lowercase
 * postal code, as civicAPI names the state, and the id is the 2-digit FIPS code,
 * as `us-atlas` does. A state with more than one time zone takes the zone of
 * most of its people.
 */
const STATES: readonly Omit<Region, 'country'>[] = [
	{ key: 'al', name: 'Alabama', id: '01', zone: 'America/Chicago' },
	{ key: 'ak', name: 'Alaska', id: '02', zone: 'America/Anchorage' },
	{ key: 'az', name: 'Arizona', id: '04', zone: 'America/Phoenix' },
	{ key: 'ar', name: 'Arkansas', id: '05', zone: 'America/Chicago' },
	{ key: 'ca', name: 'California', id: '06', zone: 'America/Los_Angeles' },
	{ key: 'co', name: 'Colorado', id: '08', zone: 'America/Denver' },
	{ key: 'ct', name: 'Connecticut', id: '09', zone: 'America/New_York' },
	{ key: 'de', name: 'Delaware', id: '10', zone: 'America/New_York' },
	{ key: 'dc', name: 'District of Columbia', id: '11', zone: 'America/New_York' },
	{ key: 'fl', name: 'Florida', id: '12', zone: 'America/New_York' },
	{ key: 'ga', name: 'Georgia', id: '13', zone: 'America/New_York' },
	{ key: 'hi', name: 'Hawaii', id: '15', zone: 'Pacific/Honolulu' },
	{ key: 'id', name: 'Idaho', id: '16', zone: 'America/Boise' },
	{ key: 'il', name: 'Illinois', id: '17', zone: 'America/Chicago' },
	{ key: 'in', name: 'Indiana', id: '18', zone: 'America/Indiana/Indianapolis' },
	{ key: 'ia', name: 'Iowa', id: '19', zone: 'America/Chicago' },
	{ key: 'ks', name: 'Kansas', id: '20', zone: 'America/Chicago' },
	{ key: 'ky', name: 'Kentucky', id: '21', zone: 'America/New_York' },
	{ key: 'la', name: 'Louisiana', id: '22', zone: 'America/Chicago' },
	{ key: 'me', name: 'Maine', id: '23', zone: 'America/New_York' },
	{ key: 'md', name: 'Maryland', id: '24', zone: 'America/New_York' },
	{ key: 'ma', name: 'Massachusetts', id: '25', zone: 'America/New_York' },
	{ key: 'mi', name: 'Michigan', id: '26', zone: 'America/Detroit' },
	{ key: 'mn', name: 'Minnesota', id: '27', zone: 'America/Chicago' },
	{ key: 'ms', name: 'Mississippi', id: '28', zone: 'America/Chicago' },
	{ key: 'mo', name: 'Missouri', id: '29', zone: 'America/Chicago' },
	{ key: 'mt', name: 'Montana', id: '30', zone: 'America/Denver' },
	{ key: 'ne', name: 'Nebraska', id: '31', zone: 'America/Chicago' },
	{ key: 'nv', name: 'Nevada', id: '32', zone: 'America/Los_Angeles' },
	{ key: 'nh', name: 'New Hampshire', id: '33', zone: 'America/New_York' },
	{ key: 'nj', name: 'New Jersey', id: '34', zone: 'America/New_York' },
	{ key: 'nm', name: 'New Mexico', id: '35', zone: 'America/Denver' },
	{ key: 'ny', name: 'New York', id: '36', zone: 'America/New_York' },
	{ key: 'nc', name: 'North Carolina', id: '37', zone: 'America/New_York' },
	{ key: 'nd', name: 'North Dakota', id: '38', zone: 'America/Chicago' },
	{ key: 'oh', name: 'Ohio', id: '39', zone: 'America/New_York' },
	{ key: 'ok', name: 'Oklahoma', id: '40', zone: 'America/Chicago' },
	{ key: 'or', name: 'Oregon', id: '41', zone: 'America/Los_Angeles' },
	{ key: 'pa', name: 'Pennsylvania', id: '42', zone: 'America/New_York' },
	{ key: 'ri', name: 'Rhode Island', id: '44', zone: 'America/New_York' },
	{ key: 'sc', name: 'South Carolina', id: '45', zone: 'America/New_York' },
	{ key: 'sd', name: 'South Dakota', id: '46', zone: 'America/Chicago' },
	{ key: 'tn', name: 'Tennessee', id: '47', zone: 'America/Chicago' },
	{ key: 'tx', name: 'Texas', id: '48', zone: 'America/Chicago' },
	{ key: 'ut', name: 'Utah', id: '49', zone: 'America/Denver' },
	{ key: 'vt', name: 'Vermont', id: '50', zone: 'America/New_York' },
	{ key: 'va', name: 'Virginia', id: '51', zone: 'America/New_York' },
	{ key: 'wa', name: 'Washington', id: '53', zone: 'America/Los_Angeles' },
	{ key: 'wv', name: 'West Virginia', id: '54', zone: 'America/New_York' },
	{ key: 'wi', name: 'Wisconsin', id: '55', zone: 'America/Chicago' },
	{ key: 'wy', name: 'Wyoming', id: '56', zone: 'America/Denver' },
]

const DEMOCRATIC: Party = { party: 'Democratic', slot: 'blue' }

const REPUBLICAN: Party = { party: 'Republican', slot: 'red' }

/** The US: its states, and the counties in each. */
export const US: Country = {
	name: 'United States',
	region: { slug: 'state', label: 'State', plural: 'States' },
	subregion: { slug: 'county', label: 'County', plural: 'Counties', id: /^\d{5}$/ },
	codes: true,
	regions: STATES.map((state) => ({ ...state, country: 'us' })),
	parties: {
		parties: [DEMOCRATIC, REPUBLICAN],
		// Amber is only for a third party, so a nonpartisan race takes zinc.
		other: { party: 'Independent and other', slot: 'amber' },
		none: new Set(['Nonpartisan', 'Write-In', NO_PARTY]),
		sides: [DEMOCRATIC, REPUBLICAN],
		code: (party) => party.charAt(0).toUpperCase(),
	},
	results: CIVIC_SOURCE,
	// The cartographic boundary files, the source of the maps of `us-atlas`.
	maps: {
		name: 'US Census Bureau',
		href: 'https://www.census.gov/geographies/mapping-files/time-series/geo/carto-boundary-file.html',
		article: true,
	},
	times: true,
}
