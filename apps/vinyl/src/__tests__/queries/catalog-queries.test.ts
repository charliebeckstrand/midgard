import { RequestError } from 'shared/auth'
import { describe, expect, it } from 'vitest'
import { albumSearchQuery } from '../../queries/catalog-queries'

/** The rule of a new try, which `queryOptions` types as a rule or a fixed value. */
const { retry, retryDelay } = albumSearchQuery('rumours') as unknown as {
	retry: (failures: number, error: Error) => boolean
	retryDelay: (failures: number) => number
}

const refusal = (status: number) => new RequestError('No.', status)

describe('the queries of the catalog', () => {
	it('ask a busy catalog again, and then give up', () => {
		expect(retry(0, refusal(503))).toBe(true)

		expect(retry(9, refusal(503))).toBe(true)

		expect(retry(10, refusal(503))).toBe(false)
	})

	it('do not ask again after a refusal', () => {
		expect(retry(0, refusal(401))).toBe(false)

		expect(retry(0, refusal(404))).toBe(false)
	})

	it('wait longer before each new try, up to a limit', () => {
		expect([0, 1, 2, 20].map(retryDelay)).toEqual([2000, 3000, 4500, 15_000])
	})
})
