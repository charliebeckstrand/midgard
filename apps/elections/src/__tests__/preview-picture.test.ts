import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PreviewPicture } from '../components/preview-picture'
import { findRegion } from '../elections/regions'
import { PREVIEW_SIZE } from '../server/preview'
import { countryPaths, subregionPaths } from '../server/shape-paths'

/** The state of a key. */
function state(key: string) {
	const region = findRegion('us', key)

	if (region === undefined) throw new Error(`The US has no ${key}.`)

	return region
}

/** The markup of a map with one Winner category for each state of `winners`. */
function mapMarkup(winners: Record<string, string | null>) {
	return renderToStaticMarkup(
		h(PreviewPicture, {
			country: 'us',
			shapes: countryPaths('us'),
			winners: new Map(Object.entries(winners)),
		}),
	)
}

describe('PreviewPicture', () => {
	it('colors a state with a winner, and not a state with a lead', () => {
		expect(mapMarkup({ '13': 'Democratic' })).toContain('text-blue-600')

		expect(mapMarkup({ '13': 'Democratic lead' })).not.toContain('text-blue-600')
	})

	it('draws the stripes of both parties on a split state', () => {
		const markup = mapMarkup({ '55': 'Split' })

		expect(markup).toContain('text-blue-600')

		expect(markup).toContain('text-red-600')

		expect(markup).toContain('url(#stripes)')
	})

	it.each([
		['Nebraska, which is wide', subregionPaths(state('ne'))],
		['Idaho, which is tall', subregionPaths(state('id'))],
		['the nation', countryPaths('us')],
	])('keeps the shape of %s, and fills the picture', (_name, shapes) => {
		const markup = renderToStaticMarkup(
			h(PreviewPicture, { country: 'us', shapes, winners: new Map() }),
		)

		const [, width, height] = markup.match(/<svg[^>]* width="([\d.]+)" height="([\d.]+)"/) ?? []

		const [, , boxWidth, boxHeight] = shapes.viewBox.split(' ').map(Number)

		expect(Number(width) / Number(height)).toBeCloseTo(Number(boxWidth) / Number(boxHeight))

		// The longer side for the ratio of the picture leaves only the inset.
		const filled = Math.max(
			Number(width) / PREVIEW_SIZE.width,
			Number(height) / PREVIEW_SIZE.height,
		)

		expect(filled).toBeGreaterThan(0.85)

		expect(filled).toBeLessThan(0.95)
	})
})

describe('countryPaths', () => {
	it('reuses the paths of each country across previews', () => {
		const us = countryPaths('us')

		expect(countryPaths('br').paths.has('01')).toBe(false)

		expect(us.paths.has('01')).toBe(true)

		expect(countryPaths('us')).toBe(us)
	})

	it('draws a line of one share of the map between large regions, and a thinner one between small regions', () => {
		const share = (country: 'us' | 'nz') => {
			const { unit, viewBox } = countryPaths(country)

			const [, , width = 0, height = 0] = viewBox.split(' ').map(Number)

			return unit / Math.max(width, height)
		}

		expect(share('us')).toBeCloseTo(1 / 500)

		// A quarter of the electorates are about 3 px wide in the picture, which is 550 px tall.
		expect(share('nz') * 550).toBeLessThan(0.5)
	})
})

describe('subregionPaths', () => {
	it('reuses the paths of a state and keeps the same id in two countries apart', () => {
		const georgia = state('ga')
		const amazonas = findRegion('br', 'am')

		if (!amazonas) throw new Error('Brazil has no Amazonas.')

		expect(amazonas.id).toBe(georgia.id)

		const counties = subregionPaths(georgia)
		const municipalities = subregionPaths(amazonas)

		expect(counties.paths.has('13121')).toBe(true)

		expect(municipalities.paths.has('1302603')).toBe(true)

		expect(subregionPaths({ ...georgia })).toBe(counties)
	})

	it('gives each county of a state a closed path', () => {
		const { paths, viewBox } = subregionPaths(state('ga'))

		expect([...paths.keys()].every((id) => id.startsWith('13'))).toBe(true)

		expect([...paths.values()].every((path) => /^M.+Z$/.test(path))).toBe(true)

		expect(viewBox.split(' ').map(Number).every(Number.isFinite)).toBe(true)
	})
})
