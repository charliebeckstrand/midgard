import { expect, it, vi } from 'vitest'
import { COUNTRY_ATLASES } from '../countries/atlases'
import { findRegion } from '../elections/regions'
import { subregionNames } from '../server/subregion-names'
import { subregionResults } from '../server/subregion-results'
import * as shapes from '../utilities/atlas-shapes'

vi.mock('../server/races', () => ({ race: vi.fn() }))

it('looks up county and municipality labels without decoding shapes or drawing icons', async () => {
	const decode = vi.spyOn(shapes, 'atlasFeatures')
	const draw = vi.spyOn(shapes, 'iconRings')
	const offices = vi.fn(() => [])

	const maryland = findRegion('us', 'md')
	const saoPaulo = findRegion('br', 'sp')

	if (!maryland || !saoPaulo) throw new Error('The registry has no Maryland or São Paulo.')

	expect(await subregionResults(offices, maryland, '24510')).toEqual({
		id: '24510',
		name: 'Baltimore City',
		races: [],
	})

	expect(await subregionResults(offices, maryland, '24005')).toMatchObject({ name: 'Baltimore' })

	expect(await subregionResults(offices, saoPaulo, '3550308')).toMatchObject({ name: 'São Paulo' })

	expect(await subregionResults(offices, saoPaulo, '3304557')).toBeNull()

	expect(offices).toHaveBeenCalledTimes(3)

	expect(draw.mock.calls.length).toBe(0)

	expect(decode.mock.calls.length).toBe(0)
})

it('joins source rows by the original atlas names without decoding shapes', () => {
	const decode = vi.spyOn(shapes, 'atlasFeatures')
	const us = subregionNames('us')

	expect(us('13').get('fulton')).toBe('13121')

	expect(us('24').has('baltimore city')).toBe(false)

	expect(subregionNames('br')('35').get('são paulo')).toBe('3550308')

	expect(subregionNames('nz')('epsom').size).toBe(0)

	expect(decode.mock.calls.length).toBe(0)
})

it('rejects an unknown atlas object instead of treating it as an empty region', () => {
	const [atlas] = COUNTRY_ATLASES.us

	if (!atlas) throw new Error('The US has no atlas.')

	expect(() => shapes.atlasIds({ ...atlas, object: 'missing' })).toThrow(
		'The atlas has no geometries for missing.',
	)
})
