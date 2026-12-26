import type { CountryRegions, Region } from './regions'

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

/** The states and the municipalities of Brazil. The id of a municipality is its 7-digit code of the IBGE. */
export const BR: CountryRegions = {
	region: { slug: 'state', label: 'State', plural: 'States' },
	subregion: {
		slug: 'municipality',
		label: 'Municipality',
		plural: 'Municipalities',
		id: /^\d{7}$/,
	},
	regions: STATES.map((state) => ({ ...state, country: 'br' })),
}
