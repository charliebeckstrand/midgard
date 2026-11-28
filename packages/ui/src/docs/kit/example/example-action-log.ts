import { createEmitter } from '../../../utilities/emitter.ts'
import type { ComponentCall } from '../../debug/component-events.ts'

// The Actions of each example: the last calls of the callbacks that its page
// gives to a component, by the file of the page. The list stays through a
// navigation, so the Actions of an example show its calls when the reader
// comes back to it.

/**
 * Whether the calls of the page at `file` go to its Actions on each load, and
 * not only under `?debug`. The file of a Controlled example does, because
 * `ExampleControlled` shows its Actions as the state of the example. The name
 * of the file gives the kind of the example (CONVENTIONS.md §13.5).
 */
export function logsEachLoad(file: string): boolean {
	return file === 'controlled.tsx' || file.endsWith('/controlled.tsx')
}

/** One call in the Actions of an example, with an id for its key. */
export type Action = ComponentCall & { id: number }

/** The most calls that the Actions of one example keep. The oldest goes first. */
export const ACTION_LIMIT = 20

const NONE: readonly Action[] = []

const actions = new Map<string, readonly Action[]>()

const changes = createEmitter()

let lastId = 0

let pending = false

/**
 * Tells the listeners one time for each task. A callback can run while React
 * renders, such as a callback that a component calls in its render, and a
 * listener that updated a view then would update a component in the render of
 * another.
 */
function emit(): void {
	if (pending) return

	pending = true

	queueMicrotask(() => {
		pending = false

		changes.emit()
	})
}

/** Adds a call to the Actions of its file, newest first. */
export function addAction(call: ComponentCall): void {
	const list = actions.get(call.file) ?? NONE

	actions.set(call.file, [{ ...call, id: ++lastId }, ...list].slice(0, ACTION_LIMIT))

	emit()
}

/** The calls in the Actions of the page at `file`, newest first. */
export function getActions(file: string): readonly Action[] {
	return actions.get(file) ?? NONE
}

// The calls of each list of files, by the key of the list, with the lists of
// the files that they come from. A snapshot keeps its identity while no list
// of its files changes, as `useSyncExternalStore` needs.
const merged = new Map<
	string,
	{ lists: readonly (readonly Action[])[]; calls: readonly Action[] }
>()

/** The calls of the pages at `files`, newest first, up to {@link ACTION_LIMIT}. */
export function readActions(files: readonly string[]): readonly Action[] {
	if (files.length === 1) return getActions(files[0] ?? '')

	const key = files.join('\n')

	const lists = files.map(getActions)

	const last = merged.get(key)

	if (last && last.lists.every((list, index) => list === lists[index])) return last.calls

	const calls = lists
		.flat()
		.toSorted((a, b) => b.id - a.id)
		.slice(0, ACTION_LIMIT)

	merged.set(key, { lists, calls: calls.length === 0 ? NONE : calls })

	return calls.length === 0 ? NONE : calls
}

/** Empties the Actions of the page at `file`. */
export function clearActions(file: string): void {
	if (!actions.delete(file)) return

	emit()
}

/** Calls `listener` after each change of the Actions. */
export const subscribeActions = changes.subscribe

/** The empty Actions, which the server renders. */
export function getNoActions(): readonly Action[] {
	return NONE
}
