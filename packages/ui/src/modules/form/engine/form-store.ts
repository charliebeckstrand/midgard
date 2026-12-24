import type { FormStateValue, FormStore } from '../../../primitives/form/context'
import { createEmitter } from '../../../utilities/emitter'
import { getOrCompute } from '../../../utilities/get-or-compute'

/** The maps of the form state that the slice of a field reads (`useFormField`), by field name. */
const FIELD_MAPS = ['values', 'errors', 'touchedFields', 'dirtyFields', 'validatingFields'] as const

/**
 * Makes the store for one form, and the function that publishes a committed
 * state to it. Both `state` and `server` start from the first state, so SSR,
 * hydration, and the first client render share one snapshot.
 *
 * A publish tells the listeners of a field only when an entry of that field
 * changes. A keystroke thus tells one field, and not each field of the form.
 *
 * @internal
 */
export function createFormStore(initial: FormStateValue): {
	store: FormStore
	publish: (state: FormStateValue) => void
} {
	let state = initial

	const { subscribe, emit } = createEmitter()

	// The values that the last `settle` call named, or `null` before one.
	let settled: FormStateValue['values'] | null = null

	const privateFields = new Set<string>()

	// The listeners of each field. A field with no listener leaves the map, so a
	// form whose field names change does not keep the old names.
	const fieldListeners = new Map<string, Set<() => void>>()

	return {
		store: {
			subscribe,
			subscribeField: (name, listener) => {
				const listeners = getOrCompute(fieldListeners, name, () => new Set<() => void>())

				listeners.add(listener)

				return () => {
					listeners.delete(listener)

					if (listeners.size === 0) fieldListeners.delete(name)
				}
			},
			getState: () => state,
			getServerState: () => initial,
			isUnsaved: () => state.dirty && state.values !== settled,
			settle: (values) => {
				settled = values

				emit()
			},
			markPrivate: (name) => {
				privateFields.add(name)
			},
			isPrivate: (name) => privateFields.has(name),
		},
		publish: (next) => {
			const prev = state

			state = next

			// A map that keeps its reference changes no entry, so the publish compares
			// the entries of the new maps only.
			const changed = FIELD_MAPS.filter((key) => prev[key] !== next[key])

			if (changed.length > 0) {
				for (const [name, listeners] of fieldListeners) {
					if (!changed.some((key) => prev[key][name] !== next[key][name])) continue

					for (const listener of [...listeners]) listener()
				}
			}

			emit()
		},
	}
}
