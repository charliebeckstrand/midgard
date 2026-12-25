import { MutationObserver, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { orderTrip } from '../../api/places-api'
import { orderTripMutation, placesKeys } from '../../queries/places-queries'
import type { Trip } from '../../types'
import { trip } from '../fixtures'

vi.mock('../../api/places-api', () => ({ orderTrip: vi.fn() }))

afterEach(() => {
	vi.mocked(orderTrip).mockReset()
})

// A request that stays open until the test settles it.
function pending() {
	let resolve!: (trip: Trip) => void

	let reject!: (error: Error) => void

	const promise = new Promise<Trip>((done, fail) => {
		resolve = done
		reject = fail
	})

	return { promise, resolve, reject }
}

const lisbon = trip('lisbon', { visitOrder: ['a', 'b', 'c'] })

const porto = trip('porto', { visitOrder: ['x', 'y'] })

function setup() {
	const client = new QueryClient()

	client.setQueryData(placesKeys.trips, [lisbon, porto])

	const move = (id: string, visitIds: string[]) =>
		new MutationObserver(client, orderTripMutation(client)).mutate({ id, visitIds })

	const order = (id: string) =>
		client.getQueryData<Trip[]>(placesKeys.trips)?.find((held) => held.id === id)?.visitOrder

	const isStale = () => client.getQueryState(placesKeys.trips)?.isInvalidated

	return { client, move, order, isStale }
}

describe('orderTripMutation', () => {
	it('puts the order in the cache before the request answers', async () => {
		const request = pending()

		vi.mocked(orderTrip).mockReturnValue(request.promise)

		const { move, order } = setup()

		const done = move('lisbon', ['b', 'a', 'c'])

		await vi.waitFor(() => expect(order('lisbon')).toEqual(['b', 'a', 'c']))

		expect(order('porto')).toEqual(['x', 'y'])

		// Mimir leaves out a visit that is no longer on the trip.
		request.resolve({ ...lisbon, visitOrder: ['b', 'a'] })

		await done

		expect(order('lisbon')).toEqual(['b', 'a'])
	})

	it('puts the order back when the request fails, and reads the trips again', async () => {
		vi.mocked(orderTrip).mockRejectedValue(new Error('offline'))

		const { move, order, isStale } = setup()

		await expect(move('lisbon', ['b', 'a', 'c'])).rejects.toThrow('offline')

		expect(order('lisbon')).toEqual(['a', 'b', 'c'])

		expect(isStale()).toBe(true)
	})

	it('keeps a later move when an earlier one answers or fails', async () => {
		const first = pending()

		const second = pending()

		const third = pending()

		vi.mocked(orderTrip)
			.mockReturnValueOnce(first.promise)
			.mockReturnValueOnce(second.promise)
			.mockReturnValueOnce(third.promise)

		const { move, order } = setup()

		const moves = [
			move('lisbon', ['b', 'a', 'c']),
			move('lisbon', ['b', 'c', 'a']),
			move('lisbon', ['c', 'b', 'a']),
		]

		await vi.waitFor(() => expect(order('lisbon')).toEqual(['c', 'b', 'a']))

		// The requests run one at a time, so Mimir stores the last move last.
		expect(orderTrip).toHaveBeenCalledTimes(1)

		first.resolve({ ...lisbon, visitOrder: ['b', 'a', 'c'] })

		await moves[0]

		expect(order('lisbon')).toEqual(['c', 'b', 'a'])

		second.reject(new Error('offline'))

		await expect(moves[1]).rejects.toThrow('offline')

		expect(order('lisbon')).toEqual(['c', 'b', 'a'])

		third.resolve({ ...lisbon, visitOrder: ['c', 'b', 'a'] })

		await moves[2]

		expect(order('lisbon')).toEqual(['c', 'b', 'a'])
	})

	it('puts back the order of one trip while a move of another is in flight', async () => {
		const first = pending()

		const second = pending()

		vi.mocked(orderTrip).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)

		const { move, order, isStale } = setup()

		const done = move('lisbon', ['b', 'a', 'c'])

		const other = move('porto', ['y', 'x'])

		await vi.waitFor(() => expect(order('porto')).toEqual(['y', 'x']))

		first.reject(new Error('offline'))

		await expect(done).rejects.toThrow('offline')

		expect(order('lisbon')).toEqual(['a', 'b', 'c'])

		expect(order('porto')).toEqual(['y', 'x'])

		// A read of the trips now would put back the old order of the other trip.
		expect(isStale()).toBe(false)

		second.resolve({ ...porto, visitOrder: ['y', 'x'] })

		await other

		expect(isStale()).toBe(true)
	})

	it('drops a read of the trips that is in flight at the move', async () => {
		vi.mocked(orderTrip).mockReturnValue(pending().promise)

		const { client, move, order } = setup()

		let answer!: (trips: Trip[]) => void

		const read = client.fetchQuery({
			queryKey: placesKeys.trips,
			queryFn: () =>
				new Promise<Trip[]>((done) => {
					answer = done
				}),
		})

		void move('lisbon', ['b', 'a', 'c'])

		await vi.waitFor(() => expect(order('lisbon')).toEqual(['b', 'a', 'c']))

		answer([lisbon, porto])

		await read.catch(() => undefined)

		expect(order('lisbon')).toEqual(['b', 'a', 'c'])
	})
})
