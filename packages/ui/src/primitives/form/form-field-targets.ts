import { createEmitter } from '../../utilities/emitter'
import type { FormEmptyTest } from './form-empty'

/**
 * The refusal of one control: it holds text that it cannot read as a value,
 * such as half a date.
 *
 * @internal
 */
export type FormFieldRefusal = {
	/** The name of the field. */
	name: string
	/** The issue that the form shows for the field. */
	issue: string
	/** Whether the control shows the issue itself, so a form-bound `Message` does not repeat it. */
	shown: boolean
	/** Whether the value of the field is empty in place of the text. A rule then cannot judge the text. */
	dropped: boolean
}

/**
 * The control ids of the fields of one form, by field name. A control that
 * binds a field registers its id, and so does a form-bound `Message`. A refused
 * submit moves the focus to the first invalid field by these ids.
 *
 * @internal
 */
export type FormFieldTargets = {
	subscribe: (listener: () => void) => () => void
	/** The control id of each registered field, by field name. A new object on each change. */
	getSnapshot: () => Readonly<Record<string, string>>
	/** Registers the control id of a field, and returns the function that removes it. */
	register: (name: string, id: string) => () => void
	/**
	 * Registers a required control of a field with the test for its empty value,
	 * and returns the function that removes it. An insertion effect calls both,
	 * and it must not set state, so the listeners run in a microtask.
	 */
	registerRequired: (name: string, isEmpty: FormEmptyTest) => () => void
	/** The test for the empty value of each required field, by field name. A new object on each change. */
	getRequired: () => Readonly<Record<string, FormEmptyTest>>
	/** Registers a form-bound error `Message` of a field, and returns the function that removes it. */
	registerMessage: (name: string) => () => void
	/** Whether the page shows the field: it has a control or a mounted error `Message`. */
	isShown: (name: string) => boolean
	/** The fields that have a mounted error `Message`. A new object on each change. */
	getMessages: () => Readonly<Record<string, true>>
	/**
	 * Sets the refusal of one control by an id of the control, or ends it with
	 * `undefined`. The form refuses a submit while a control has a refusal.
	 */
	setRefusal: (control: string, refusal: FormFieldRefusal | undefined) => void
	/**
	 * Holds the refusal of a control whose effects stopped, because an
	 * `<Activity>` hides it or it unmounts. The refusal stays until
	 * `endHeldRefusals` ends it, or the control sets it again.
	 */
	holdRefusal: (control: string) => void
	/** Ends each held refusal that `ends` accepts. A live control ends its own. */
	endHeldRefusals: (ends: (control: string, refusal: FormFieldRefusal) => boolean) => void
	/** The refusals by field name. A new object on each change. */
	getRefusals: () => Readonly<Record<string, FormFieldRefusal>>
}

/**
 * A map of counted registrations. Each live registration of a key holds a
 * value, and the last one gives the value of the key.
 *
 * @internal
 */
function createRegistrations<V>() {
	const entries = new Map<string, V[]>()

	return {
		get: (key: string) => entries.get(key)?.at(-1),
		add: (key: string, value: V) => {
			entries.set(key, [...(entries.get(key) ?? []), value])
		},
		/** Removes one registration of `value` under `key`. Returns false when there is none. */
		remove: (key: string, value: V) => {
			const values = entries.get(key) ?? []

			const index = values.lastIndexOf(value)

			if (index === -1) return false

			const rest = values.toSpliced(index, 1)

			if (rest.length > 0) entries.set(key, rest)
			else entries.delete(key)

			return true
		},
		keys: () => entries.keys(),
		/** The value of each key. */
		snapshot: (): Readonly<Record<string, V>> =>
			Object.fromEntries([...entries].map(([key, values]) => [key, values.at(-1) as V])),
	}
}

/**
 * Makes the registry of control ids for one form. Each change gives a new
 * snapshot object, so a subscriber renders again only on a change.
 *
 * @remarks A control and its `Message` can register one field with the same
 * id. The registry counts each registration, so the end of one does not remove
 * the other. The last registration of a name gives its id.
 * @internal
 */
export function createFormFieldTargets(): FormFieldTargets {
	const ids = createRegistrations<string>()

	let targets: Readonly<Record<string, string>> = {}

	const messages = createRegistrations<string>()

	let messageNames: Readonly<Record<string, true>> = {}

	const required = createRegistrations<FormEmptyTest>()

	let requiredTests: Readonly<Record<string, FormEmptyTest>> = {}

	const refusing = new Map<string, FormFieldRefusal>()

	const held = new Set<string>()

	let refusals: Readonly<Record<string, FormFieldRefusal>> = {}

	const { subscribe, emit } = createEmitter()

	/** Writes the id that `name` gives now into the snapshot, and emits on a change. */
	function publish(name: string) {
		const id = ids.get(name)

		if (targets[name] === id) return

		const { [name]: _, ...rest } = targets

		targets = id === undefined ? rest : { ...rest, [name]: id }

		emit()
	}

	/** Writes the snapshot of the refusals, and emits. */
	function publishRefusals() {
		refusals = Object.fromEntries([...refusing.values()].map((entry) => [entry.name, entry]))

		emit()
	}

	function publishMessages() {
		messageNames = Object.fromEntries([...messages.keys()].map((name) => [name, true]))

		emit()
	}

	/** Writes the snapshot of the required fields, and emits after the commit. */
	function publishRequired() {
		requiredTests = required.snapshot()

		queueMicrotask(emit)
	}

	return {
		subscribe,
		getSnapshot: () => targets,
		register: (name, id) => {
			ids.add(name, id)

			publish(name)

			return () => {
				if (ids.remove(name, id)) publish(name)
			}
		},
		registerRequired: (name, isEmpty) => {
			required.add(name, isEmpty)

			publishRequired()

			return () => {
				if (required.remove(name, isEmpty)) publishRequired()
			}
		},
		getRequired: () => requiredTests,
		registerMessage: (name) => {
			messages.add(name, name)

			publishMessages()

			return () => {
				if (messages.remove(name, name)) publishMessages()
			}
		},
		isShown: (name) => ids.get(name) !== undefined || messages.get(name) !== undefined,
		getMessages: () => messageNames,
		setRefusal: (control, refusal) => {
			held.delete(control)

			if (refusal) refusing.set(control, refusal)
			else if (!refusing.delete(control)) return

			publishRefusals()
		},
		holdRefusal: (control) => {
			if (refusing.has(control)) held.add(control)
		},
		endHeldRefusals: (ends) => {
			let ended = false

			for (const control of held) {
				const refusal = refusing.get(control)

				if (!refusal || !ends(control, refusal)) continue

				held.delete(control)

				refusing.delete(control)

				ended = true
			}

			if (ended) publishRefusals()
		},
		getRefusals: () => refusals,
	}
}
