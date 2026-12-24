// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createFormStore } from '../../modules/form/engine/form-store'
import type { FormStateValue } from '../../primitives/form/context'

function makeState(values: Record<string, unknown>): FormStateValue {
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
		rowKeys: {},
	}
}

describe('createFormStore', () => {
	it('starts both snapshots from the first state', () => {
		const initial = makeState({ name: '' })

		const { store } = createFormStore(initial)

		expect(store.getState()).toBe(initial)

		expect(store.getServerState()).toBe(initial)
	})

	it('publishes a state to the subscribers, and keeps the server snapshot', () => {
		const initial = makeState({ name: '' })

		const { store, publish } = createFormStore(initial)

		const listener = vi.fn()

		store.subscribe(listener)

		const next = makeState({ name: 'Jane' })

		publish(next)

		expect(listener).toHaveBeenCalledOnce()

		expect(store.getState()).toBe(next)

		expect(store.getServerState()).toBe(initial)
	})

	it('stops a listener that unsubscribes', () => {
		const { store, publish } = createFormStore(makeState({}))

		const listener = vi.fn()

		const unsubscribe = store.subscribe(listener)

		unsubscribe()

		publish(makeState({ name: 'Jane' }))

		expect(listener).not.toHaveBeenCalled()
	})

	it('tells the listeners of a field in a row only when the value of that field changes', () => {
		const { store, publish } = createFormStore(makeState({ stops: [{ day: 1 }, { day: 2 }] }))

		const listeners = [vi.fn(), vi.fn()]

		for (const [index, listener] of listeners.entries()) {
			store.subscribeField(`stops.${index}.day`, listener)
		}

		publish(makeState({ stops: [{ day: 1 }, { day: 3 }] }))

		expect(listeners.map((listener) => listener.mock.calls.length)).toEqual([0, 1])
	})

	it('tells the listeners of a field only when an entry of that field changes', () => {
		const initial = makeState({ name: '', email: '' })

		const { store, publish } = createFormStore(initial)

		const name = vi.fn()

		const email = vi.fn()

		store.subscribeField('name', name)

		store.subscribeField('email', email)

		publish({ ...initial, values: { name: 'Jane', email: '' } })

		expect(name).toHaveBeenCalledOnce()

		expect(email).not.toHaveBeenCalled()

		publish({ ...store.getState(), errors: { email: ['Required'] } })

		expect(name).toHaveBeenCalledOnce()

		expect(email).toHaveBeenCalledOnce()

		publish({
			...store.getState(),
			values: { name: 'Jo', email: '' },
			validatingFields: { email: true },
		})

		expect(name).toHaveBeenCalledTimes(2)

		expect(email).toHaveBeenCalledTimes(2)

		publish({ ...store.getState(), submitting: true })

		expect(name).toHaveBeenCalledTimes(2)

		expect(email).toHaveBeenCalledTimes(2)
	})

	it('stops a field listener that unsubscribes, and keeps the other listeners of the field', () => {
		const initial = makeState({ name: '' })

		const { store, publish } = createFormStore(initial)

		const listener = vi.fn()

		const other = vi.fn()

		const unsubscribe = store.subscribeField('name', listener)

		store.subscribeField('name', other)

		unsubscribe()

		publish({ ...initial, values: { name: 'Jane' } })

		expect(listener).not.toHaveBeenCalled()

		expect(other).toHaveBeenCalledOnce()
	})

	it('calls only the listeners that a field held when the publish started', () => {
		const initial = makeState({ name: '' })

		const { store, publish } = createFormStore(initial)

		const late = vi.fn()

		store.subscribeField('name', () => store.subscribeField('name', late))

		publish({ ...initial, values: { name: 'Jane' } })

		expect(late).not.toHaveBeenCalled()
	})

	it('holds an edit as unsaved until a caller settles its values', () => {
		const { store, publish } = createFormStore(makeState({ name: '' }))

		expect(store.isUnsaved()).toBe(false)

		publish({ ...makeState({ name: 'Jane' }), dirty: true })

		expect(store.isUnsaved()).toBe(true)

		const listener = vi.fn()

		store.subscribe(listener)

		store.settle(store.getState().values)

		expect(store.isUnsaved()).toBe(false)

		expect(listener).toHaveBeenCalledOnce()

		const saved = store.getState().values

		publish({ ...makeState({ name: 'Joan' }), dirty: true })

		expect(store.isUnsaved()).toBe(true)

		// A submit that ends after a later edit names the values that it saved.
		store.settle(saved)

		expect(store.isUnsaved()).toBe(true)
	})

	it('holds the text of an empty field as unsaved until a discard', () => {
		const { store, publish } = createFormStore(makeState({ day: null }))

		store.setUnread('a', { name: 'day', text: '05', last: undefined })

		expect(store.isUnsaved()).toBe(true)

		// A save does not hold the text.
		store.settle(store.getState().values)

		expect(store.isUnsaved()).toBe(true)

		store.discard()

		expect(store.isUnsaved()).toBe(false)

		store.setUnread('a', { name: 'day', text: '05/0', last: undefined })

		expect(store.isUnsaved()).toBe(true)

		publish(makeState({ day: new Date(0) }))

		expect(store.getUnread()).toEqual([])

		expect(store.isUnsaved()).toBe(false)
	})

	it('drops the text of a row that is gone', () => {
		const { store, publish } = createFormStore(makeState({ stops: [{ day: undefined }] }))

		store.setUnread('a', { name: 'stops.0.day', text: '05', last: new Date(0) })

		expect(store.getUnread()).toHaveLength(1)

		publish(makeState({ stops: [] }))

		expect(store.getUnread()).toEqual([])

		expect(store.isUnsaved()).toBe(false)
	})
})
