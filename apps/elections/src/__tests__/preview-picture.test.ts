import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PreviewPicture } from '../components/preview-picture'
import { PREVIEW_SIZE } from '../server/preview'
import { countyPaths, statePaths } from '../server/shape-paths'

/** The markup of a map with one Winner category for each state of `winners`. */
function mapMarkup(winners: Record<string, string | null>) {
	return renderToStaticMarkup(
		h(PreviewPicture, { shapes: statePaths(), winners: new Map(Object.entries(winners)) }),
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
		['Nebraska, which is wide', countyPaths('31')],
		['Idaho, which is tall', countyPaths('16')],
		['the nation', statePaths()],
	])('keeps the shape of %s, and fills the picture', (_name, shapes) => {
		const markup = renderToStaticMarkup(h(PreviewPicture, { shapes, winners: new Map() }))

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

describe('countyPaths', () => {
	it('gives each county of a state a closed path', () => {
		const { paths, viewBox } = countyPaths('13')

		expect([...paths.keys()].every((fips) => fips.startsWith('13'))).toBe(true)

		expect([...paths.values()].every((path) => /^M.+Z$/.test(path))).toBe(true)

		expect(viewBox.split(' ').map(Number).every(Number.isFinite)).toBe(true)
	})
})
