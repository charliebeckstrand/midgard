// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createPhotonProvider } from '../../components/address-input'
import {
	makeFeature,
	requested,
	requestedUrls,
	stubEmptyFetch,
	stubFeatures,
} from '../helpers/photon'

const { signal } = new AbortController()

describe('createPhotonProvider with a position', () => {
	it('answers with what is near the position, from the reverse endpoint', async () => {
		const fetchMock = stubFeatures(makeFeature({ name: 'Inn', city: 'Manzanita' }))

		const matches = await createPhotonProvider()(' 45.7184,-123.9351 ', { signal })

		expect(requested(fetchMock)).toEqual([
			'https://photon.komoot.io/reverse?lat=45.7184&lon=-123.9351&radius=50&limit=5',
		])

		expect(matches.map((match) => match.label)).toEqual(['Inn'])
	})

	it.each(['90, 180', '-90, -180'])('takes the end of the range in %s', async (query) => {
		const fetchMock = stubFeatures()

		await createPhotonProvider()(query, { signal })

		expect(requested(fetchMock)[0]).toContain('/reverse?')
	})

	it('answers with nothing, and does not search the text, where nothing is near', async () => {
		const fetchMock = stubFeatures()

		await expect(createPhotonProvider()('0, -140', { signal })).resolves.toEqual([])

		expect(requested(fetchMock)).toHaveLength(1)
	})

	it('keeps the limit, the language, and the filters of the provider', async () => {
		const fetchMock = stubFeatures()

		await createPhotonProvider({
			limit: 2,
			lang: 'de',
			layers: ['city', 'state'],
			osmTag: ['place'],
		})('1, 2', { signal })

		const params = requestedUrls(fetchMock)[0]?.searchParams

		expect(params?.get('limit')).toBe('2')

		expect(params?.get('lang')).toBe('de')

		expect(params?.getAll('layer')).toEqual(['city', 'state'])

		expect(params?.getAll('osm_tag')).toEqual(['place'])
	})

	it.each([
		['https://geo.example/v1/api/?key=abc', 'https://geo.example/v1/reverse?key=abc&lat=1'],
		['/api', '/reverse?lat=1'],
	])('finds the reverse endpoint next to %s', async (endpoint, start) => {
		const fetchMock = stubFeatures()

		await createPhotonProvider({ endpoint })('1, 2', { signal })

		expect(requested(fetchMock)[0]).toContain(start)
	})

	it.each([
		['a path that does not end in api', '/api/photon', '1, 2'],
		['a path that ends in a longer word', '/photon-api', '1, 2'],
		['a latitude out of range', undefined, '91, 2'],
		['a south latitude out of range', undefined, '-91, 2'],
		['a longitude out of range', undefined, '1, 181'],
		['a number with no comma', undefined, '1 2'],
		['three numbers', undefined, '1, 2, 3'],
	])('searches the query as typed for %s', async (_, endpoint, query) => {
		const fetchMock = stubEmptyFetch()

		await createPhotonProvider({ endpoint })(query, { signal })

		expect(requested(fetchMock).every((url) => !url.includes('reverse'))).toBe(true)

		expect(requested(fetchMock).at(-1)).toContain(
			`q=${new URLSearchParams([['', query]]).toString().slice(1)}`,
		)
	})
})
