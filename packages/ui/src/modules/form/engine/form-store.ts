import type { FormStateValue, FormStore } from '../../../primitives/form/context'
import type { Emitter } from '../../../utilities/emitter'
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

	const fieldEmitters = new Map<string, Emitter>()

	return {
		store: {
			subscribe,
			subscribeField: (name, listener) =>
				getOrCompute(fieldEmitters, name, createEmitter).subscribe(listener),
			getState: () => state,
			getServerState: () => initial,
		},
		publish: (next) => {
			const prev = state

			state = next

			// A map that keeps its reference changes no entry, so only the new maps
			// are read for each field.
			const changed = FIELD_MAPS.filter((key) => prev[key] !== next[key])

			if (changed.length > 0) {
				for (const [name, emitter] of fieldEmitters) {
					if (changed.some((key) => prev[key][name] !== next[key][name])) emitter.emit()
				}
			}

			emit()
		},
	}
}
