import { cities } from '../../../data/places.ts'
import { words } from '../../../data/words.ts'
import { names } from '../../../kit/proper-names.ts'

/** A region, a city, or a depot of the fleet. A region holds cities, and a city holds depots. */
export type Place = { id: string; label: string; children?: Place[] }

const regions = words('fleet-region', {
	west: 'West',
	central: 'Central',
	south: 'South',
	east: 'East',
})

const citiesByRegion: Readonly<Record<keyof typeof regions, readonly (keyof typeof cities)[]>> = {
	west: ['seattle', 'portland', 'sacramento', 'sanFrancisco', 'fresno', 'losAngeles', 'sanDiego'],
	central: ['chicago', 'naperville', 'joliet', 'rockford', 'springfield', 'denver', 'saltLakeCity'],
	south: ['austin', 'dallas', 'houston', 'sanAntonio', 'elPaso', 'atlanta', 'savannah', 'macon'],
	east: ['boston', 'newYork'],
}

let next = 101

/** The depots of a city: one to three, each named by its code, such as "DEP-101". */
function buildDepots(index: number): Place[] {
	const codes = names(Array.from({ length: 1 + (index % 3) }, () => `DEP-${next++}`))

	return codes.map((code) => ({ id: code, label: code }))
}

/** The regions of the fleet, with their cities and the depots of each city. */
export const places: Place[] = Object.entries(citiesByRegion).map(([region, keys]) => ({
	id: region,
	label: regions[region as keyof typeof regions],
	children: keys.map((key, index) => ({
		id: key,
		label: cities[key],
		children: buildDepots(index),
	})),
}))

export const getKey = (place: Place) => place.id

export const getLabel = (place: Place) => place.label

export const getChildren = (place: Place) => place.children

/** The levels of the picker: the regions, then their cities, then their depots. */
export const levels = [
	{ label: 'Regions' },
	{ label: 'Cities', prompt: 'Select a region to see its cities.' },
	{ label: 'Depots', prompt: 'Select a city to see its depots.' },
]
