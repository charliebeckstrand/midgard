import { foldText } from 'ui/core'
import { NO_PARTY } from '../no-party'
import type { Country } from '../types'

/** The electorates of the 2026 election: the 64 general electorates, then the 7 Māori electorates. */
const ELECTORATES: readonly string[] = [
	'Auckland Central',
	'Banks Peninsula',
	'Botany',
	'Christchurch Central',
	'Christchurch East',
	'Coromandel',
	'Dunedin',
	'East Cape',
	'East Coast Bays',
	'Epsom',
	'Glendene',
	'Hamilton East',
	'Hamilton West',
	'Henderson',
	'Hutt South',
	'Ilam',
	'Invercargill',
	'Kaikōura',
	'Kaipara ki Mahurangi',
	'Kapiti',
	'Kenepuru',
	'Māngere',
	'Manurewa',
	'Maungakiekie',
	'Mt Albert',
	'Mt Maunganui',
	'Mt Roskill',
	'Napier',
	'Nelson',
	'New Plymouth',
	'North Shore',
	'Northcote',
	'Northland',
	'Ōtāhuhu',
	'Pakuranga',
	'Palmerston North',
	'Papakura',
	'Port Waikato',
	'Rangitata',
	'Rangitīkei',
	'Remutaka',
	'Rotorua',
	'Selwyn',
	'Southland',
	'Taieri',
	'Takanini',
	'Tāmaki',
	'Taranaki-King Country',
	'Taupō',
	'Tauranga',
	'Tukituki',
	'Upper Harbour',
	'Waikato',
	'Waimakariri',
	'Wairarapa',
	'Waitākere',
	'Waitaki',
	'Wellington Bays',
	'Wellington North',
	'West Coast-Tasman',
	'Whanganui',
	'Whangaparāoa',
	'Whangārei',
	'Wigram',
	'Hauraki-Waikato',
	'Ikaroa-Rāwhiti',
	'Tāmaki Makaurau',
	'Te Tai Hauāuru',
	'Te Tai Tokerau',
	'Te Tai Tonga',
	'Waiariki',
]

/** The code of each party with a color of its own, as the Electoral Commission writes it. */
const CODES: Readonly<Record<string, string>> = {
	National: 'NAT',
	Labour: 'LAB',
	Green: 'GP',
	ACT: 'ACT',
	'NZ First': 'NZF',
	Opportunity: 'OPP',
	'Te Pāti Māori': 'TPM',
}

/**
 * New Zealand. It has no states: its regions are the electorates, and each of
 * them elects one member of the House. The general and the Māori electorates
 * each cover the whole country.
 */
export const NZ: Country = {
	name: 'New Zealand',
	region: { slug: 'electorate', label: 'Electorate', plural: 'Electorates' },
	subregion: null,
	codes: false,
	regions: ELECTORATES.map((name) => {
		const key = foldText(name).replaceAll(' ', '-')

		return { country: 'nz', key, name, id: key, zone: 'Pacific/Auckland' }
	}),
	parties: {
		parties: [
			{ party: 'National', slot: 'blue' },
			{ party: 'Labour', slot: 'red' },
			{ party: 'Green', slot: 'green' },
			{ party: 'ACT', slot: 'amber' },
			{ party: 'NZ First', slot: 'rose' },
			{ party: 'Opportunity', slot: 'sky' },
			// Far from the red of Labour, because the two parties share the Māori map.
			{ party: 'Te Pāti Māori', slot: 'violet' },
		],
		other: { party: 'Other', slot: 'zinc' },
		none: new Set(['Independent', NO_PARTY]),
		code: (party) => CODES[party] ?? party,
	},
	results: {
		name: 'Electoral Commission',
		href: 'https://electionresults.govt.nz/electionresults_2026/',
		article: true,
	},
	// The electorates of 2025, with the coast of the statistical areas. Its license asks for this credit.
	maps: {
		name: 'Stats NZ',
		href: 'https://datafinder.stats.govt.nz/data/category/electorates/2025/final/',
		article: false,
	},
	times: false,
}
