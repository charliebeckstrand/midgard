import type { JsonValue } from 'ui/json-tree'

export const sample: JsonValue = {
	id: 8,
	name: 'Mia Chen',
	active: true,
	meta: null,
	tags: ['developer', 'platform'],
	address: {
		city: 'Portland',
		zip: '97205',
		geo: { lat: 45.515, lng: -122.679 },
	},
	orders: [
		{ id: 1, total: 19.99, shipped: true },
		{ id: 2, total: 7.5, shipped: false },
	],
}
