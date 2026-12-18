import { act, renderHook } from '@testing-library/react'
import { describe, expect, vi } from 'vitest'
import type { ToastData } from '../../components/toast/types'
import { useToastQueue } from '../../components/toast/use-toast-queue'
import { createValueStore } from '../../utilities/emitter'
import { it } from '../helpers/fake-clock'

function makeToast(id: string): ToastData {
	return { id, title: id, duration: 1000 }
}

/** A queue over `ids`. `shown` holds the ids that a viewport shows. */
function setup(ids: string[], shown: Set<string> = new Set(ids)) {
	const store = createValueStore(ids.map(makeToast))

	const onRemove = vi.fn()

	const { result } = renderHook(() => useToastQueue(store, (id) => shown.has(id), onRemove))

	const left = () => store.get().map((toast) => toast.id)

	const removed = () => onRemove.mock.calls.map(([toast]) => toast.id)

	return { queue: result, store, left, removed }
}

describe('useToastQueue', () => {
	it('drains the given toasts from the head, one on each exit', () => {
		const { queue, left } = setup(['a', 'b', 'c'])

		act(() => queue.current.start(['a', 'b']))

		expect(left()).toEqual(['b', 'c'])

		act(() => queue.current.exited('a'))

		expect(left()).toEqual(['c'])

		act(() => queue.current.exited('b'))

		expect(left()).toEqual(['c'])
	})

	it('adds ids to a waiting queue without a second removal before the exit', () => {
		const { queue, left } = setup(['a', 'b'])

		act(() => queue.current.start(['a']))

		act(() => queue.current.start(['b']))

		// The stagger holds: `b` waits for the exit of `a`.
		expect(left()).toEqual(['b'])

		act(() => queue.current.exited('a'))

		expect(left()).toEqual([])
	})

	it('waits for the exit, however long it takes', async ({ clock }) => {
		const { queue, left } = setup(['a', 'b'])

		act(() => queue.current.start(['a', 'b']))

		await clock.advance(60_000)

		expect(left()).toEqual(['b'])
	})

	it('goes on at once after a toast that no viewport shows', () => {
		const { queue, left, removed } = setup(['a', 'b', 'c'], new Set(['b']))

		act(() => queue.current.start(['a', 'b', 'c']))

		// `a` has no exit, so `b` goes at once. `c` waits for the exit of `b`.
		expect(removed()).toEqual(['a', 'b'])

		expect(left()).toEqual(['c'])
	})

	it('ignores the exit of a toast that it does not wait for', () => {
		const { queue, left } = setup(['a', 'b', 'c'])

		act(() => queue.current.start(['a', 'b']))

		act(() => queue.current.exited('c'))

		expect(left()).toEqual(['b', 'c'])
	})

	it('drains a toast whose id is an empty string, and the ids behind it', () => {
		const { queue, left, removed } = setup(['', 'b'])

		act(() => queue.current.start(['', 'b']))

		// An empty id is a valid id, not the end of the queue.
		expect(left()).toEqual(['b'])

		act(() => queue.current.exited(''))

		expect(left()).toEqual([])

		expect(removed()).toEqual(['', 'b'])
	})

	it('skips an id that left the list after it was queued', () => {
		const { queue, store, left, removed } = setup(['a', 'b', 'c'])

		act(() => queue.current.start(['a', 'b', 'c']))

		store.set(store.get().filter((toast) => toast.id !== 'b'))

		act(() => queue.current.exited('a'))

		expect(left()).toEqual([])

		expect(removed()).toEqual(['a', 'c'])
	})

	it('goes on when a new toast takes the id whose exit it waits for', () => {
		const { queue, left } = setup(['a', 'b'])

		act(() => queue.current.start(['a', 'b']))

		// A new toast under `a` keeps the node, so the exit of `a` does not end.
		act(() => queue.current.unqueue('a'))

		expect(left()).toEqual([])
	})

	it('empties the queue on stop()', () => {
		const { queue, left } = setup(['a', 'b'])

		act(() => queue.current.start(['a', 'b']))

		act(() => queue.current.stop())

		act(() => queue.current.exited('a'))

		expect(left()).toEqual(['b'])
	})

	it('keeps the wait for a running exit through stop()', () => {
		const { queue, left } = setup(['a', 'b'])

		act(() => queue.current.start(['a', 'b']))

		act(() => queue.current.stop())

		// The exit of `a` still runs, so `b` waits for it.
		act(() => queue.current.start(['b']))

		expect(left()).toEqual(['b'])

		act(() => queue.current.exited('a'))

		expect(left()).toEqual([])
	})

	it('handles an empty toast list without crashing', () => {
		const { queue, removed } = setup([])

		act(() => queue.current.start(['a']))

		expect(removed()).toEqual([])
	})
})
