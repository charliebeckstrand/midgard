import { createEmitter } from '../../../utilities/emitter.ts'

// The changes of the state of the examples that a Reset frame shows. An example
// changes its state only through a callback that it gives a component, such as
// the `onOpenChange` of an alert. The docs plugin wraps each such callback
// (`debug/component-events.ts`), and each call of a callback of a watched file
// counts one change of that file. The frame shows Reset after a change, and not
// before, because a Reset before a change does nothing.

const watched = new Set<string>()

const counts = new Map<string, number>()

const changes = createEmitter()

let pending = false

/**
 * Counts the calls of the callbacks of the pages at `files` from now on. A
 * frame watches the files of its example before the example renders, so the
 * first render of the example already gives its callbacks wrapped.
 */
export function watchChanges(files: readonly string[]): void {
	for (const file of files) watched.add(file)
}

/** Whether the calls of the callbacks of the page at `file` count as changes. */
export function isWatched(file: string): boolean {
	return watched.has(file)
}

/**
 * Counts one change of the page at `file`. The listeners hear of it one time
 * for each task, because a callback can run while React renders.
 */
export function markChange(file: string): void {
	counts.set(file, (counts.get(file) ?? 0) + 1)

	if (pending) return

	pending = true

	queueMicrotask(() => {
		pending = false

		changes.emit()
	})
}

/** The count of the changes of the pages at `files` since the page loaded. */
export function readChanges(files: readonly string[]): number {
	let total = 0

	for (const file of files) total += counts.get(file) ?? 0

	return total
}

/** Calls `listener` after each change. */
export const subscribeChanges = changes.subscribe

/** The count of the changes that the server renders: none. */
export function getNoChanges(): number {
	return 0
}
