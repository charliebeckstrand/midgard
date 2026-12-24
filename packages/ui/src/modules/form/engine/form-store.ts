import type { FormStateValue, FormStore, FormUnreadText } from '../../../primitives/form/context'
import { readField } from '../../../primitives/form/form-path'
import { createEmitter } from '../../../utilities/emitter'
import { getOrCompute } from '../../../utilities/get-or-compute'
import { hasRow } from './form-rows'

/** The maps of the form state that hold an entry of a field by its name (`useFormField`). */
const FIELD_MAPS = ['errors', 'touchedFields', 'dirtyFields', 'validatingFields'] as const

/**
 * Tells for a field name if an entry of the field differs between two states,
 * or `undefined` when no entry can differ. A map that keeps its reference
 * changes no entry, so the function compares the entries of the new maps only.
 */
function changedEntry(
	prev: FormStateValue,
	next: FormStateValue,
): ((name: string) => boolean) | undefined {
	const maps = FIELD_MAPS.filter((key) => prev[key] !== next[key])

	const written = prev.values !== next.values

	if (!written && maps.length === 0) return undefined

	// A field of a row has its value in the list, not under its own name.
	return (name) =>
		maps.some((key) => prev[key][name] !== next[key][name]) ||
		(written && readField(prev.values, name) !== readField(next.values, name))
}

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

	// The values that the last `settle` or `discard` call named, or `null` before one.
	let settled: FormStateValue['values'] | null = null

	// The text of each control that its value does not hold, by an id of the control.
	const unread = new Map<string, FormUnreadText>()

	// The texts whose field is still empty. A hidden control keeps its text when
	// another part of the form writes the field or removes its row. Such a text
	// no longer stands for the value.
	let unreadTexts: readonly FormUnreadText[] = []

	const readTexts = () => {
		unreadTexts = [...unread.values()].filter(
			({ name }) => hasRow(state.values, name) && (readField(state.values, name) ?? null) === null,
		)
	}

	let settledUnread = new Set<FormUnreadText>()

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
			isUnsaved: () =>
				(state.dirty && state.values !== settled) ||
				unreadTexts.some((text) => !settledUnread.has(text)),
			settle: (values) => {
				settled = values

				emit()
			},
			discard: () => {
				settled = state.values

				settledUnread = new Set(unreadTexts)

				emit()
			},
			setUnread: (control, text) => {
				if (unread.get(control) === text) return

				if (text) unread.set(control, text)
				else unread.delete(control)

				readTexts()

				emit()
			},
			getUnread: () => unreadTexts,
			markPrivate: (name) => {
				privateFields.add(name)
			},
			// The value of a list holds each field of its rows, so one private field of
			// a row makes the list private.
			isPrivate: (name) =>
				privateFields.has(name) || [...privateFields].some((held) => held.startsWith(`${name}.`)),
		},
		publish: (next) => {
			const prev = state

			state = next

			if (prev.values !== next.values) readTexts()

			const changed = changedEntry(prev, next)

			if (changed) {
				for (const [name, listeners] of fieldListeners) {
					if (!changed(name)) continue

					for (const listener of [...listeners]) listener()
				}
			}

			emit()
		},
	}
}
