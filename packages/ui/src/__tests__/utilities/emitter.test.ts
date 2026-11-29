// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createEmitter, createValueStore } from '../../utilities/emitter'

describe('createEmitter', () => {
	it('calls each listener once per emit, and stops after the unsubscribe', () => {
		const { subscribe, emit } = createEmitter()

		const listener = vi.fn()

		const unsubscribe = subscribe(listener)

		emit()

		expect(listener).toHaveBeenCalledTimes(1)

		unsubscribe()

		emit()

		expect(listener).toHaveBeenCalledTimes(1)
	})

	// A listener that subscribes another during an emit must not reach it in the same emit.
	it('calls the listeners that were present when the emit started', () => {
		const { subscribe, emit } = createEmitter()

		const late = vi.fn()

		subscribe(() => subscribe(late))

		emit()

		expect(late).not.toHaveBeenCalled()

		emit()

		expect(late).toHaveBeenCalledTimes(1)
	})
})

describe('createValueStore', () => {
	it('holds the initial value, and calls each listener for a new value', () => {
		const store = createValueStore('a')

		const listener = vi.fn()

		store.subscribe(listener)

		expect(store.get()).toBe('a')

		store.set('b')

		expect(store.get()).toBe('b')

		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('calls no listener for a write of the same value by Object.is', () => {
		const store = createValueStore(Number.NaN)

		const listener = vi.fn()

		store.subscribe(listener)

		store.set(Number.NaN)

		expect(listener).not.toHaveBeenCalled()
	})

	// A write that `same` matches must keep the old value, so the snapshot keeps its identity.
	it('keeps the current value for a write that `same` matches', () => {
		const initial = { id: 1 }

		const store = createValueStore(initial, (a, b) => a.id === b.id)

		const listener = vi.fn()

		store.subscribe(listener)

		store.set({ id: 1 })

		expect(store.get()).toBe(initial)

		expect(listener).not.toHaveBeenCalled()

		store.set({ id: 2 })

		expect(store.get()).toEqual({ id: 2 })

		expect(listener).toHaveBeenCalledTimes(1)
	})
})
