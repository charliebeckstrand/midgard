import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OfficePicture, RacePicture } from '../components/preview-picture'
import { findContest, findElection } from '../elections/registry'
import { readNationalRace } from '../server/civic-race'
import { countyPaths, statePaths } from '../server/shape-paths'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'

const midterms = findElection('2026', 'us', 'midterms')

const contest = midterms && findContest(midterms, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

const entries = readEntries(contest, readNationalRace(87528, senate))

const [georgia, alaska] = ['ga', 'ak'].map((key) =>
	entries.find((entry) => entry.state.key === key),
)

if (!georgia?.called || alaska === undefined || alaska.called) {
	throw new Error('The fixture has no called Georgia race and open Alaska race.')
}

/** The markup of a map picture with one Winner category for each state of `winners`. */
function mapMarkup(winners: Record<string, string | null>) {
	return renderToStaticMarkup(
		h(OfficePicture, {
			title: 'Senate',
			parties: [],
			shapes: statePaths(),
			winners: new Map(Object.entries(winners)),
			mapWidth: 740,
		}),
	)
}

describe('RacePicture', () => {
	it('gives the shares of a called race', () => {
		const markup = renderToStaticMarkup(
			h(RacePicture, {
				title: 'Georgia Senate',
				entry: georgia,
				shapes: countyPaths('13'),
				winners: new Map(),
			}),
		)

		expect(markup).toContain('Ossoff')

		expect(markup).toMatch(/\d\d\.\d\d%/)
	})

	it('names the candidates of a race that is not called, with no share', () => {
		const markup = renderToStaticMarkup(
			h(RacePicture, {
				title: 'Alaska Senate',
				entry: alaska,
				shapes: countyPaths('02'),
				winners: new Map(),
			}),
		)

		expect(markup).toContain('Peltola')

		expect(markup).not.toContain('%')
	})
})

describe('OfficePicture', () => {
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
})

describe('the size of a map', () => {
	it.each([
		['Nebraska, which is wide', countyPaths('31')],
		['Idaho, which is tall', countyPaths('16')],
		['the nation', statePaths()],
	])('keeps the shape of %s, and fits its box', (_name, shapes) => {
		const markup = renderToStaticMarkup(
			h(OfficePicture, { title: 'House', parties: [], shapes, winners: new Map(), mapWidth: 430 }),
		)

		const [, width, height] = markup.match(/<svg[^>]* width="([\d.]+)" height="([\d.]+)"/) ?? []

		const [, , boxWidth, boxHeight] = shapes.viewBox.split(' ').map(Number)

		expect(Number(width) / Number(height)).toBeCloseTo(Number(boxWidth) / Number(boxHeight))

		expect(Number(width)).toBeLessThanOrEqual(430)

		expect(Number(height)).toBeLessThanOrEqual(500)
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
