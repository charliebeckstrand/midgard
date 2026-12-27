import type { AddressProvider } from 'ui/address-input'
import { describe, expect, it, vi } from 'vitest'
import {
	parsePosition,
	withNearby,
	withPositions,
} from '../../components/place-form-drawer/place-coordinates'

const { signal } = new AbortController()

describe('parsePosition', () => {
	const manzanita = { latitude: 45.7184, longitude: -123.9351 }

	it.each([
		'45.7184, -123.9351',
		'  45.7184,-123.9351 ',
		'45.7184 -123.9351',
		'45.7184° N, 123.9351° W',
		'45.7184N 123.9351W',
		'N 45.7184, W 123.9351',
		'N 45.7184 W 123.9351',
		'45.7184 n 123.9351 w',
	])('reads %j', (text) => {
		expect(parsePosition(text)).toEqual(manzanita)
	})

	it('reads degrees, minutes, and seconds, with typed or typographic marks', () => {
		const position = { latitude: 45.718389, longitude: -123.935111 }

		expect(parsePosition('45°43\'06.2"N 123°56\'06.4"W')).toEqual(position)

		expect(parsePosition('45° 43′ 06.2″ N, 123° 56′ 06.4″ W')).toEqual(position)
	})

	it('reads a south latitude and an east longitude', () => {
		expect(parsePosition('33.8568° S, 151.2153° E')).toEqual({
			latitude: -33.8568,
			longitude: 151.2153,
		})
	})

	it.each([
		'',
		'45.7184',
		'45.7184,',
		'Clearwater Restaurant',
		'16020 SW Tualatin',
		'1, 2, 3',
		'0x10, 5',
		// The name of a shop.
		'7 11',
		// Out of range.
		'90.5, 10',
		'10, 180.5',
		// The letters of the wrong axis.
		'45.7184 W, 123.9351 N',
	])('does not read %j', (text) => {
		expect(parsePosition(text)).toBeUndefined()
	})

	it('reads a number that ends in a point, as the reader types it', () => {
		expect(parsePosition('45.7184, -123.')).toEqual({ latitude: 45.7184, longitude: -123 })
	})

	it('takes the ends of the range', () => {
		expect(parsePosition('-90, 180')).toEqual({ latitude: -90, longitude: 180 })
	})
})

describe('withPositions', () => {
	it('hands each other query to the geocoder as typed', async () => {
		const found = [{ id: 'a', label: 'A' }]

		const geocode = vi.fn<AddressProvider>().mockResolvedValue(found)

		await expect(withPositions(geocode)('Clearwater ', { signal })).resolves.toBe(found)

		expect(geocode).toHaveBeenCalledWith('Clearwater ', { signal })
	})

	it('answers coordinates with their own position and the nearest town', async () => {
		const geocode = vi.fn<AddressProvider>().mockResolvedValue([
			{ id: 'peak', label: 'Peak', address: { state: 'Oregon' }, latitude: 1, longitude: 2 },
			{
				id: 'inn',
				label: 'Inn',
				name: 'Inn',
				address: { street: '1 Main', city: 'Manzanita', state: 'Oregon', country: 'United States' },
				latitude: 3,
				longitude: 4,
			},
		])

		await expect(withPositions(geocode)('45.7184° N, 123.9351° W', { signal })).resolves.toEqual([
			{
				id: 'coordinates',
				label: '45.7184, -123.9351',
				description: 'Near Manzanita, Oregon',
				address: { city: 'Manzanita', state: 'Oregon', country: 'United States' },
				latitude: 45.7184,
				longitude: -123.9351,
			},
		])

		expect(geocode).toHaveBeenCalledWith('45.7184, -123.9351', { signal })
	})

	it('names the country where the town has no state, and the region where there is no town', async () => {
		const geocode = vi
			.fn<AddressProvider>()
			.mockResolvedValueOnce([
				{ id: 'a', label: 'A', address: { city: 'Oslo', country: 'Norway' } },
			])
			.mockResolvedValueOnce([
				{ id: 'b', label: 'B', address: { state: 'Alaska', country: 'United States' } },
			])

		const search = withPositions(geocode)

		const [town] = await search('59.9, 10.7', { signal })

		const [region] = await search('65, -150', { signal })

		expect(town?.description).toBe('Near Oslo, Norway')

		expect(region?.description).toBe('Alaska, United States')
	})

	it('answers with the position alone where the geocoder finds nothing or fails', async () => {
		const alone = [{ id: 'coordinates', label: '0, -140', latitude: 0, longitude: -140 }]

		const geocode = vi
			.fn<AddressProvider>()
			.mockResolvedValueOnce([])
			.mockRejectedValueOnce(new Error('down'))

		await expect(withPositions(geocode)('0, -140', { signal })).resolves.toEqual(alone)

		await expect(withPositions(geocode)('0, -140', { signal })).resolves.toEqual(alone)
	})

	it('rejects where the search was stopped', async () => {
		const stopped = AbortSignal.abort()

		const geocode = vi.fn<AddressProvider>().mockRejectedValue(new Error('aborted'))

		await expect(withPositions(geocode)('0, -140', { signal: stopped })).rejects.toBe(
			stopped.reason,
		)
	})
})

describe('withNearby', () => {
	const here = { latitude: 45.7184, longitude: -123.9351 }

	const own = { ...here, id: 'coordinates', label: '45.7184, -123.9351' }

	const inn = { id: 'inn', label: 'Inn', address: { city: 'Tillamook', state: 'Oregon' } }

	const house = { id: 'house', label: '1 Main', address: { city: 'Manzanita', state: 'Oregon' } }

	it('answers an empty query with what is near, and then with the position and its own town', async () => {
		const geocode = vi.fn<AddressProvider>().mockResolvedValue([inn])

		const search = withPositions(vi.fn<AddressProvider>().mockResolvedValue([house]))

		await expect(withNearby(here, geocode, search)(' ', { signal })).resolves.toEqual([
			inn,
			{ ...own, description: 'Near Manzanita, Oregon', address: house.address },
		])

		expect(geocode).toHaveBeenCalledWith('45.7184, -123.9351', { signal })
	})

	it('answers with the position alone where the geocoder fails', async () => {
		const down = vi.fn<AddressProvider>().mockRejectedValue(new Error('down'))

		await expect(withNearby(here, down, withPositions(down))('', { signal })).resolves.toEqual([
			own,
		])
	})

	it('rejects where the search was stopped', async () => {
		const stopped = AbortSignal.abort()

		const down = vi.fn<AddressProvider>().mockRejectedValue(new Error('aborted'))

		await expect(withNearby(here, down, withPositions(down))('', { signal: stopped })).rejects.toBe(
			stopped.reason,
		)
	})

	it('hands each other query to the search', async () => {
		const geocode = vi.fn<AddressProvider>()

		const search = vi.fn<AddressProvider>().mockResolvedValue([inn])

		await expect(withNearby(here, geocode, search)('inn', { signal })).resolves.toEqual([inn])

		expect(search).toHaveBeenCalledWith('inn', { signal })

		expect(geocode).not.toHaveBeenCalled()
	})
})
