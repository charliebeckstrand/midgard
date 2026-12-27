import { describe, expect, it } from 'vitest'
import { compareLabels, countryLabel } from '../../utilities/country-labels'
import { atlasNames } from '../../utilities/places-atlas'

describe('countryLabel', () => {
	// A new version of the atlas can abbreviate another name or change one that
	// has a label. Each abbreviation of the atlas ends in a period or joins "St".
	it('leaves no country with an abbreviated name', () => {
		const short = atlasNames('countries')
			.map(countryLabel)
			.filter((label) => /\.|^St\b/.test(label))

		expect(short).toEqual([])
	})

	it('gives each country a label of its own', () => {
		const labels = atlasNames('countries').map(countryLabel)

		expect(new Set(labels).size).toBe(labels.length)
	})

	// A state and a country can have the same atlas name, such as Georgia, and one
	// function names both.
	it('keeps the name of each state', () => {
		expect(atlasNames('states').map(countryLabel)).toEqual(atlasNames('states'))
	})
})

describe('compareLabels', () => {
	it('puts two atlas names in the order of their labels', () => {
		expect(['Spain', 'S. Sudan', 'Slovenia'].sort(compareLabels)).toEqual([
			'Slovenia',
			'S. Sudan',
			'Spain',
		])
	})
})
