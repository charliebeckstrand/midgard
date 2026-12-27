import { describe, expect, it, vi } from 'vitest'

vi.mock('shared/mimir', () => ({
	createMimirClient: () => ({
		PUT: async (path: string, init: unknown) => ({
			data: { path, init },
			response: { ok: true, status: 200 },
		}),
	}),
}))

const { orderTrip } = await import('../../api/places-api')

describe('orderTrip', () => {
	it('sends the ids of the visits in their order', async () => {
		expect(await orderTrip('t1', ['b', 'a'])).toEqual({
			path: '/api/places/trips/{id}/order',
			init: { params: { path: { id: 't1' } }, body: { visitIds: ['b', 'a'] } },
		})
	})
})
