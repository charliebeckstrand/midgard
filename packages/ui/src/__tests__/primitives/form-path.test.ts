// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parseFormPath, readField } from '../../primitives/form/form-path'

const values = {
	name: 'Ada',
	extra: undefined,
	stops: [{ day: 1 }],
	address: { 0: { city: 'Oslo' } },
}

describe('parseFormPath', () => {
	it('reads a row at each index, also of an absent row', () => {
		expect(parseFormPath(values, 'stops.12.day')).toEqual({
			list: 'stops',
			index: 12,
			field: 'day',
		})
	})

	it('reads a row of a list that holds no value yet', () => {
		expect(parseFormPath(values, 'extra.0.day')).toEqual({ list: 'extra', index: 0, field: 'day' })
	})

	it.each([
		['a key of the values', 'name'],
		['a field that holds no list', 'address.0.city'],
		['a list that is not there', 'guests.0.name'],
		['a row with no field', 'stops.0'],
	])('gives no path for %s', (_, name) => {
		expect(parseFormPath(values, name)).toBeUndefined()
	})
})

describe('readField', () => {
	it('gives the value of a field in a row, and undefined for an absent row', () => {
		expect(readField(values, 'name')).toBe('Ada')

		expect(readField(values, 'stops.0.day')).toBe(1)

		expect(readField(values, 'stops.1.day')).toBeUndefined()

		expect(readField(values, 'extra.0.day')).toBeUndefined()
	})
})
