// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, inject, it } from 'vitest'
import { propertySeed, test, untilAbort } from './property'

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

it('runs no more examples after Vitest aborts the test', async () => {
	const controller = new AbortController()

	const seen: number[] = []

	let hooks = 0

	const result = await fc.check(
		fc.asyncProperty(fc.constant(42), async (value) => {
			seen.push(value)
			controller.abort()
		}),
		{
			numRuns: 3,
			plugins: [
				fc.beforeEach(() => {
					hooks++
				}),
				untilAbort(() => controller.signal),
			],
		},
	)

	expect(result.interrupted).toBe(true)

	expect(seen).toEqual([42])

	expect(hooks).toBe(1)
})

it('runs no example if Vitest aborts in the hook before it', async () => {
	const controller = new AbortController()

	const seen: number[] = []

	const result = await fc.check(
		fc.asyncProperty(fc.constant(42), async (value) => {
			seen.push(value)
		}),
		{
			numRuns: 3,
			plugins: [fc.beforeEach(() => controller.abort()), untilAbort(() => controller.signal)],
		},
	)

	expect(result.interrupted).toBe(true)

	expect(seen).toEqual([])
})

it('does not run a rejected hook again to shrink after an abort', async () => {
	const controller = new AbortController()

	let hooks = 0

	const result = await fc.check(
		fc.asyncProperty(fc.integer(), async () => true),
		{
			examples: [[42]],
			plugins: [
				fc.beforeEach(async () => {
					hooks++
					controller.abort()
					throw new Error('hook failed')
				}),
				untilAbort(() => controller.signal),
			],
		},
	)

	expect(result.failed).toBe(true)

	expect(hooks).toBe(1)
})
