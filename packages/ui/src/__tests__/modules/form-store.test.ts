// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createFormStore } from '../../modules/form/engine/form-store'
import type { FormSnapshot } from '../../primitives/form/context'

function makeState(values: Record<string, unknown>): FormSnapshot {
	return {
		values,
		errors: {},
		touchedFields: {},
		dirtyFields: {},
		validatingFields: {},
		dirty: false,
		valid: true,
		touched: false,
		validating: false,
		submitting: false,
		formError: null,
	}
}

describe('createFormStore', () => {
	it('starts both snapshots from the first state', () => {
		const initial = makeState({ name: '' })

		const { store } = createFormStore(initial)

		expect(store.getSnapshot()).toBe(initial)

		expect(store.getServerSnapshot()).toBe(initial)
	})

	it('publishes a state to the subscribers, and keeps the server snapshot', () => {
		const initial = makeState({ name: '' })

		const { store, publish } = createFormStore(initial)

		const listener = vi.fn()

		store.subscribe(listener)

		const next = makeState({ name: 'Jane' })

		publish(next)

		expect(listener).toHaveBeenCalledOnce()

		expect(store.getSnapshot()).toBe(next)

		expect(store.getServerSnapshot()).toBe(initial)
	})

	it('stops a listener that unsubscribes', () => {
		const { store, publish } = createFormStore(makeState({}))

		const listener = vi.fn()

		const unsubscribe = store.subscribe(listener)

		unsubscribe()

		publish(makeState({ name: 'Jane' }))

		expect(listener).not.toHaveBeenCalled()
	})
})
