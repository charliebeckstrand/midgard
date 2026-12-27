import type { Region } from '../../elections/regions'
import { CIVIC_SOURCE } from '../civic-source'
import { NO_PARTY } from '../no-party'
import type { Country } from '../types'

/**
 * The states of Brazil and the Federal District, by name. The key is the
 * lowercase code of the state, as civicAPI names it, and the id is the 2-digit
 * code of the IBGE, which starts the code of each municipality of the state. A
 * state with more than one time zone takes the zone of most of its people.
 */
const STATES: readonly Omit<Region, 'country'>[] = [
	{ key: 'ac', name: 'Acre', id: '12', zone: 'America/Rio_Branco' },
	{ key: 'al', name: 'Alagoas', id: '27', zone: 'America/Maceio' },
	{ key: 'ap', name: 'Amapá', id: '16', zone: 'America/Belem' },
	{ key: 'am', name: 'Amazonas', id: '13', zone: 'America/Manaus' },
	{ key: 'ba', name: 'Bahia', id: '29', zone: 'America/Bahia' },
	{ key: 'ce', name: 'Ceará', id: '23', zone: 'America/Fortaleza' },
	{ key: 'df', name: 'Distrito Federal', id: '53', zone: 'America/Sao_Paulo' },
	{ key: 'es', name: 'Espírito Santo', id: '32', zone: 'America/Sao_Paulo' },
	{ key: 'go', name: 'Goiás', id: '52', zone: 'America/Sao_Paulo' },
	{ key: 'ma', name: 'Maranhão', id: '21', zone: 'America/Fortaleza' },
	{ key: 'mt', name: 'Mato Grosso', id: '51', zone: 'America/Cuiaba' },
	{ key: 'ms', name: 'Mato Grosso do Sul', id: '50', zone: 'America/Campo_Grande' },
	{ key: 'mg', name: 'Minas Gerais', id: '31', zone: 'America/Sao_Paulo' },
	{ key: 'pa', name: 'Pará', id: '15', zone: 'America/Belem' },
	{ key: 'pb', name: 'Paraíba', id: '25', zone: 'America/Fortaleza' },
	{ key: 'pr', name: 'Paraná', id: '41', zone: 'America/Sao_Paulo' },
	{ key: 'pe', name: 'Pernambuco', id: '26', zone: 'America/Recife' },
	{ key: 'pi', name: 'Piauí', id: '22', zone: 'America/Fortaleza' },
	{ key: 'rj', name: 'Rio de Janeiro', id: '33', zone: 'America/Sao_Paulo' },
	{ key: 'rn', name: 'Rio Grande do Norte', id: '24', zone: 'America/Fortaleza' },
	{ key: 'rs', name: 'Rio Grande do Sul', id: '43', zone: 'America/Sao_Paulo' },
	{ key: 'ro', name: 'Rondônia', id: '11', zone: 'America/Porto_Velho' },
	{ key: 'rr', name: 'Roraima', id: '14', zone: 'America/Boa_Vista' },
	{ key: 'sc', name: 'Santa Catarina', id: '42', zone: 'America/Sao_Paulo' },
	{ key: 'sp', name: 'São Paulo', id: '35', zone: 'America/Sao_Paulo' },
	{ key: 'se', name: 'Sergipe', id: '28', zone: 'America/Maceio' },
	{ key: 'to', name: 'Tocantins', id: '17', zone: 'America/Araguaina' },
]

/** Brazil: its states, and the municipalities in each. */
export const BR: Country = {
	name: 'Brazil',
	region: { slug: 'state', label: 'State', plural: 'States' },
	subregion: {
		slug: 'municipality',
		label: 'Municipality',
		plural: 'Municipalities',
		id: /^\d{7}$/,
	},
	codes: true,
	regions: STATES.map((state) => ({ ...state, country: 'br' })),
	parties: {
		parties: [
			{ party: 'PL', slot: 'blue' },
			{ party: 'PT', slot: 'red' },
			{ party: 'Republicanos', slot: 'violet' },
			{ party: 'PP', slot: 'sky' },
			{ party: 'PSD', slot: 'orange' },
			{ party: 'MDB', slot: 'amber' },
		],
		other: { party: 'Other', slot: 'zinc' },
		none: new Set([NO_PARTY]),
		// Most parties are known by their code, and civicAPI gives it as the name.
		code: (party) => party,
	},
	results: CIVIC_SOURCE,
	// The municipal mesh, the source of the shapes of this folder. Its terms ask for this credit.
	maps: {
		name: 'IBGE',
		href: 'https://www.ibge.gov.br/en/geosciences/territorial-organization/territorial-meshes/18890-municipal-mesh.html',
		article: true,
	},
	times: false,
}
