import { createEmitter } from '../../utilities/emitter'

/**
 * The target of one field in an error summary: the id of its control, and the
 * text of its label when a field `Label` names that control.
 *
 * @internal
 */
export type FormFieldTarget = {
	id: string
	label?: string
}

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
 * The control ids and the labels of the fields of one form, by field name. A
 * control that binds a field registers the id of its control, and so does a
 * form-bound `Message`. A field `Label` registers its text by the id of its
 * control. A `FormErrorSummary` links each invalid field to that id, and names
 * the field with that text.
 *
 * @internal
 */
export type FormFieldTargets = {
	subscribe: (listener: () => void) => () => void
	getSnapshot: () => Readonly<Record<string, FormFieldTarget>>
	/** Registers the control id of a field, and returns the function that removes it. */
	register: (name: string, id: string) => () => void
	/** Registers the label text of a control by its id, and returns the function that removes it. */
	registerLabel: (id: string, label: string) => () => void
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
	/**
	 * Registers a mounted `FormErrorSummary`, and returns the function that
	 * removes it. A summary takes the focus after a failed submit, so the form
	 * does not move the focus while one is mounted.
	 */
	registerSummary: () => () => void
	/** Whether a `FormErrorSummary` is mounted in the form. */
	hasSummary: () => boolean
}

/**
 * A map of counted registrations. Each live registration of a key holds a
 * value, and the last one gives the value of the key.
 *
 * @internal
 */
function createRegistrations() {
	const entries = new Map<string, string[]>()

	return {
		get: (key: string) => entries.get(key)?.at(-1),
		add: (key: string, value: string) => {
			entries.set(key, [...(entries.get(key) ?? []), value])
		},
		/** Removes one registration of `value` under `key`. Returns false when there is none. */
		remove: (key: string, value: string) => {
			const values = entries.get(key) ?? []

			const index = values.lastIndexOf(value)

			if (index === -1) return false

			const rest = values.toSpliced(index, 1)

			if (rest.length > 0) entries.set(key, rest)
			else entries.delete(key)

			return true
		},
		keys: () => entries.keys(),
	}
}

/**
 * Makes the registry of control ids and labels for one form. Each change gives
 * a new snapshot object, so a subscriber renders again only on a change.
 *
 * @remarks A control and its `Message` can register one field with the same
 * id. The registry counts each registration, so the end of one does not remove
 * the other. The last registration of a name gives its id, and the last
 * registration of an id gives its label.
 * @internal
 */
export function createFormFieldTargets(): FormFieldTargets {
	const ids = createRegistrations()

	const labels = createRegistrations()

	let targets: Readonly<Record<string, FormFieldTarget>> = {}

	const messages = createRegistrations()

	let messageNames: Readonly<Record<string, true>> = {}

	const refusing = new Map<string, FormFieldRefusal>()

	const held = new Set<string>()

	let refusals: Readonly<Record<string, FormFieldRefusal>> = {}

	const { subscribe, emit } = createEmitter()

	// The count of mounted summaries. A count, so the end of one does not hide another.
	let summaries = 0

	/** Writes the target that `name` gives now into `next`, and returns true on a change. */
	function write(next: Record<string, FormFieldTarget>, name: string): boolean {
		const id = ids.get(name)

		const label = id === undefined ? undefined : labels.get(id)

		const current = targets[name]

		if (current?.id === id && current?.label === label) return false

		if (id === undefined) delete next[name]
		else next[name] = label === undefined ? { id } : { id, label }

		return true
	}

	/** Writes the target of each name in `names` into the snapshot, and emits on a change. */
	function publish(names: Iterable<string>) {
		const next = { ...targets }

		let changed = false

		for (const name of names) changed = write(next, name) || changed

		if (!changed) return

		targets = next

		emit()
	}

	/** Writes the snapshot of the refusals, and emits. */
	function publishRefusals() {
		refusals = Object.fromEntries([...refusing.values()].map((entry) => [entry.name, entry]))

		emit()
	}

	/** The names whose registered control id is `id`. */
	function findNames(id: string): string[] {
		return [...ids.keys()].filter((name) => ids.get(name) === id)
	}

	function publishMessages() {
		messageNames = Object.fromEntries([...messages.keys()].map((name) => [name, true]))

		emit()
	}

	return {
		subscribe,
		getSnapshot: () => targets,
		register: (name, id) => {
			ids.add(name, id)

			publish([name])

			return () => {
				if (ids.remove(name, id)) publish([name])
			}
		},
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
		registerSummary: () => {
			summaries += 1

			let removed = false

			return () => {
				if (removed) return

				removed = true

				summaries -= 1
			}
		},
		hasSummary: () => summaries > 0,
		registerLabel: (id, label) => {
			labels.add(id, label)

			publish(findNames(id))

			return () => {
				if (labels.remove(id, label)) publish(findNames(id))
			}
		},
	}
}
