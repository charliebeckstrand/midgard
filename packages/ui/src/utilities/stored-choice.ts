import { readCookie, writeCookie } from '../core/cookie.ts'
import { createEmitter } from './emitter.ts'
import { getOrCompute } from './get-or-compute.ts'

/**
 * One stored choice of the reader: its key, the values it can hold, and the
 * value with no stored choice. The appearance choices, the sidebar, and the
 * locale each store a choice. A server reads the cookie of a choice, so its
 * first paint shows the choice.
 *
 * @internal
 */
export type StoredChoice<T extends string> = {
	/**
	 * The name of the `localStorage` entry and of the cookie that hold the
	 * choice. A server reads the cookie with {@link parseChoice}. In the browser,
	 * the cookie wins over `localStorage`, so the server and the browser read
	 * the same value. The copy in `localStorage` tells the other tabs about a
	 * change, and it keeps the choice when the cookie expires. In a tab that
	 * hears of a change, the copy wins until the cookie holds the same value.
	 */
	key: string
	values: readonly T[]
	fallback: T
	/**
	 * The new value of each old value that a later version renamed. A stored old
	 * value reads as its new value, so a rename does not reset the choice of a
	 * reader. The new value must be one of `values`.
	 */
	renamed?: Readonly<Record<string, T>>
}

// The value of `choice` that `raw` holds, or `undefined` when it holds none.
// A value of the choice wins over a renamed value of the same name, so an app
// can still give a value the old name.
function matchChoice<T extends string>(
	{ values, renamed }: StoredChoice<T>,
	raw: string | null | undefined,
): T | undefined {
	const value = values.find((option) => option === raw)

	if (value !== undefined || raw == null || !renamed || !Object.hasOwn(renamed, raw)) return value

	return values.find((option) => option === renamed[raw])
}

// Holds each choice whose write to storage throws (cookies off, a full quota,
// some embedded contexts). A read prefers it, so the choice still applies for
// the life of the page when `getItem` works and `setItem` throws.
const memory = new Map<string, string>()

// The key of each choice that another tab changed, until its cookie holds the
// value of its copy in `localStorage`. The `storage` event can come before this
// tab can read the new cookie, but the copy has the new value at the event. A
// read thus prefers the copy until then.
const ahead = new Set<string>()

const choiceChange = createEmitter()

// The cookies of the page, and the cookie of each choice that a read got,
// since the last microtask checkpoint. Each subscriber reads its choice in
// each render. A read of `document.cookie` is slow, so one render pass would
// read and parse the cookies many times. One read serves each choice until the
// checkpoint. The copy goes at the next checkpoint, at the latest when the task
// ends, so a change from outside this task always applies. `writeChoice` and
// `restoreChoiceCookie` remove the copy after they write a cookie.
let cookieText: string | undefined

const mirrors = new Map<string, string | undefined>()

function clearMirror() {
	cookieText = undefined

	mirrors.clear()
}

// The value of `choice` in `localStorage`, or `undefined` when the value is
// absent or is not one of the values of the choice.
function readStored<T extends string>(choice: StoredChoice<T>): T | undefined {
	const { key } = choice

	let stored = memory.get(key) ?? null

	if (stored === null) {
		try {
			stored = localStorage.getItem(key)
		} catch {}
	}

	return matchChoice(choice, stored)
}

// The value of `choice` in its cookie, or `undefined` when the cookie holds no
// value of the choice.
function readMirror<T extends string>(choice: StoredChoice<T>): T | undefined {
	if (cookieText === undefined) {
		cookieText = document.cookie

		queueMicrotask(clearMirror)
	}

	const cookies = cookieText

	return matchChoice(
		choice,
		getOrCompute(mirrors, choice.key, (key) => readCookie(key, cookies)),
	)
}

/**
 * Reads the stored value of `choice`: the value in its cookie, else the value
 * in `localStorage`, else the fallback of the choice. A value that is not one
 * of the values of the choice does not count. After a change in another tab,
 * the value in `localStorage` comes first until the cookie holds the same value.
 *
 * A read keeps a copy of the cookie until the microtasks of the task run.
 * Only {@link writeChoice} and {@link restoreChoiceCookie} change the copy
 * before then.
 *
 * @internal
 */
export function readChoice<T extends string>(choice: StoredChoice<T>): T {
	const mirror = readMirror(choice)

	if (!ahead.has(choice.key)) return mirror ?? readStored(choice) ?? choice.fallback

	const stored = readStored(choice)

	if (stored === mirror) ahead.delete(choice.key)

	return stored ?? mirror ?? choice.fallback
}

/**
 * The value of `choice` that `raw` holds, else the fallback of the choice. A
 * server reads the cookie of a choice with it.
 *
 * @internal
 */
export function parseChoice<T extends string>(
	choice: StoredChoice<T>,
	raw: string | null | undefined,
): T {
	return matchChoice(choice, raw) ?? choice.fallback
}

/**
 * Stores `value` in `localStorage` and in the cookie of `choice`, and notifies
 * every subscriber in this page. When `localStorage` refuses the write, the
 * value stays in memory for the life of the page, and the old copy goes.
 *
 * @internal
 */
export function writeChoice<T extends string>({ key }: StoredChoice<T>, value: T) {
	try {
		localStorage.setItem(key, value)

		memory.delete(key)
	} catch {
		memory.set(key, value)

		// The copy still has the old value, and a tab that prefers its copy would
		// read it. The removal also tells the other tabs about the change.
		try {
			localStorage.removeItem(key)
		} catch {}
	}

	writeCookie(key, value)

	clearMirror()

	choiceChange.emit()
}

/**
 * Writes the value in `localStorage` to the cookie of `choice` when the cookie
 * holds no value of the choice. A choice stored before the choice had a cookie,
 * and a choice whose cookie expired, thus reach the server again. Call it in an
 * effect.
 *
 * @internal
 */
export function restoreChoiceCookie<T extends string>(choice: StoredChoice<T>) {
	if (readMirror(choice) !== undefined) return

	const stored = readStored(choice)

	if (stored === undefined) return

	writeCookie(choice.key, stored)

	clearMirror()
}

/**
 * Subscribes to changes of the stored choices: writes in this page, and
 * `storage` events from other tabs of the same origin.
 *
 * @internal
 */
export function subscribeChoices(listener: () => void) {
	const unsubscribe = choiceChange.subscribe(listener)

	// A write in another tab replaces the value in memory, so that write applies.
	const onStorage = (event: StorageEvent) => {
		if (event.key === null) {
			memory.clear()
		} else {
			memory.delete(event.key)

			if (event.newValue !== null) ahead.add(event.key)
		}

		listener()
	}

	window.addEventListener('storage', onStorage)

	return () => {
		unsubscribe()

		window.removeEventListener('storage', onStorage)
	}
}
