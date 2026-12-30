// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, inject, it } from 'vitest'
import { propertySeed, test } from './property'

const file = 'src/__tests__/helpers/property.test.ts'

const label = 'generates the first example from the run seed'

/** The first integer of a run of fast-check with the given seed. */
function firstInteger(seed: number): number | undefined {
	return fc.sample(fc.integer(), { seed, numRuns: 1 })[0]
}

test.prop([fc.integer()], { numRuns: 1 })(label, (value) => {
	const run = inject('propertySeed')

	expect(Number.isFinite(run)).toBe(true)

	expect(value).toBe(firstInteger(propertySeed(run, file, label)))
})

describe('property seeds', () => {
	test.prop([fc.integer()], { numRuns: 1 })(label, (value) => {
		const seed = propertySeed(inject('propertySeed'), `${file} > property seeds`, label)

		expect(value).toBe(firstInteger(seed))
	})

	test.prop([fc.integer()], { numRuns: 1, seed: 0 })('keeps an explicit zero seed', (value) => {
		expect(value).toBe(firstInteger(0))
	})

	it('changes the seed with the run, file, suite or property name', () => {
		const seeds = [
			propertySeed(5808, file, label),
			propertySeed(5809, file, label),
			propertySeed(5808, 'other.test.ts', label),
			propertySeed(5808, `${file} > property seeds`, label),
			propertySeed(5808, file, 'other property'),
		]

		expect(new Set(seeds).size).toBe(seeds.length)
	})
})
