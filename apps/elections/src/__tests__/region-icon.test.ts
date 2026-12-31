// @vitest-environment jsdom

import { render, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { RegionIcon } from '../components/region-icon'
import { COUNTRIES } from '../countries'
import type { Region } from '../elections/regions'
import { findRegion, findRegionById } from '../elections/regions'
import * as shapes from '../utilities/atlas-shapes'

/** The icon of a state: its box, the points of its path, and the count of its parts. */
const drawn = async (region: Region) => {
	const { container } = render(h(RegionIcon, { region }))

	await waitFor(() => expect(container.querySelector('path')).toBeInTheDocument())

	const [left = 0, top = 0, width = 0, height = 0] = (
		container.querySelector('svg')?.getAttribute('viewBox') ?? ''
	)
		.split(' ')
		.map(Number)

	const path = container.querySelector('path')?.getAttribute('d') ?? ''

	const points = path
		.split(/[MLZ]+/)
		.filter((point) => point !== '')
		.map((point) => point.split(',').map(Number))

	return { container, left, top, width, height, points, parts: path.split('M').length - 1 }
}

describe('RegionIcon', async () => {
	it('reuses an outline across searches and keeps the same id in two countries apart', async () => {
		const georgia = findRegionById('us', '13')
		const amazonas = findRegionById('br', '13')

		if (!georgia || !amazonas) throw new Error('The registry has no Georgia or Amazonas.')

		const first = await drawn(georgia)
		const other = await drawn(amazonas)

		expect(other.points.length).toBeGreaterThan(0)

		expect(other.points).not.toEqual(first.points)

		const decode = vi.spyOn(shapes, 'atlasFeatures')
		const path = vi.spyOn(shapes, 'ringsPath')
		const again = await drawn({ ...georgia })

		expect(again.points).toEqual(first.points)

		expect(decode.mock.calls.length).toBe(0)

		expect(path.mock.calls.length).toBe(0)
	})

	it('shows no icon for an id that the atlas does not have', async () => {
		const georgia = findRegion('us', 'ga')

		if (georgia === undefined) throw new Error('The registry has no Georgia.')

		const { container, rerender } = render(h(RegionIcon, { region: georgia }))

		await waitFor(() => expect(container.querySelector('path')).toBeInTheDocument())

		rerender(h(RegionIcon, { region: { ...georgia, id: 'missing' } }))

		expect(container).toBeEmptyDOMElement()
	})

	it.each(COUNTRIES.us.regions)('draws $name to the edges of its box', async (region) => {
		const { left, top, width, height, points } = await drawn(region)

		const xs = points.map(([x = Number.NaN]) => x)

		const ys = points.map(([, y = Number.NaN]) => y)

		expect(width).toBeGreaterThan(0)

		expect(height).toBeGreaterThan(0)

		expect(Math.min(...xs)).toBe(left)

		expect(Math.min(...ys)).toBe(top)

		expect(Math.max(...xs)).toBeCloseTo(left + width)

		expect(Math.max(...ys)).toBeCloseTo(top + height)
	})

	// Each part under the smallest share of the largest part is out, so a chain of
	// small islands does not make the state small in its box.
	it.each([
		['ak', 'the mainland of Alaska with no Aleutian Islands', 1],
		['hi', 'the larger islands of Hawaii', 7],
		['va', 'Virginia with its Eastern Shore', 2],
		['mi', 'the two peninsulas of Michigan', 2],
	])('draws for %s %s', async (key, _what, parts) => {
		const region = findRegion('us', key)

		if (region === undefined) throw new Error(`The app has no state ${key}.`)

		expect((await drawn(region)).parts).toBe(parts)
	})

	it('is hidden from a screen reader, because the name of the state is beside it', async () => {
		const [region] = COUNTRIES.us.regions

		if (region === undefined) throw new Error('The app has no states.')

		expect((await drawn(region)).container.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
			'true',
		)
	})
})
