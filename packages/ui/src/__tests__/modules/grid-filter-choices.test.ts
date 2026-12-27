// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { choicesQuery, filterChoices } from '../../modules/grid/engine/grid-filter/choices'
import type { QueryField } from '../../modules/query/engine/types'

const field: QueryField = { name: 'name', label: 'Name', type: 'select' }

describe('filterChoices', () => {
	it('leaves out a declared option with a blank value, which a rule cannot match', () => {
		const options = [
			{ label: 'Unassigned', value: '' },
			{ label: 'Manager', value: 'manager' },
		]

		expect(filterChoices(options, null, [undefined])).toEqual([
			{ label: 'Manager', value: 'manager', count: undefined },
		])
	})

	it('adds one choice for two applied spellings that no choice holds', () => {
		const applied = choicesQuery(field, ['Lee', 'lee', 'Ann'])

		const facets = { values: [{ value: 'Ann', count: 2 }], span: undefined, whole: true }

		expect(filterChoices(undefined, facets, [applied])).toEqual([
			{ label: 'Ann', value: 'Ann', count: 2 },
			{ label: 'Lee', value: 'Lee', count: 0 },
		])
	})
})
