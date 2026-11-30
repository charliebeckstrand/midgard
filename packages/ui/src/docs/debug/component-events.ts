import type { JsonValue } from 'ui/json-tree'
import { getOrCompute } from '../../utilities/get-or-compute.ts'
import { sameElements } from '../../utilities/same-elements.ts'
import { addAction, logsEachLoad } from '../kit/example/example-action-log.ts'
import { isWatched, markChange } from '../kit/example/example-changes.ts'
import { isDebugging } from './debug.ts'

// The component events of the docs: each call of an `on…` callback that a
// page gives to a component, such as the `onValueChange` of `Tabs`. The docs
// plugin sends each value that the JSX of a page gives to a component through
// the function of `bindComponentEvents` (`plugin/component-events.ts`), and
// the callback can be the value, or it can be in the value, such as the
// `onValueChange` of the `sort` of `Grid`. Each call goes to the Actions of
// the example of its file (`kit/example/example-action-log.ts`).

type Callback = (...args: unknown[]) => unknown

/** One call of a callback that a page gives to a component. */
export type ComponentCall = {
	/** The file of the page in `pages/`, such as `components/tabs/basic.tsx`. */
	file: string
	/** The component, such as `Tabs`. */
	name: string
	/** The path of the callback in the value of the prop, such as `onValueChange` or `sort.onValueChange`. */
	path: string
	/** The text of the line, such as `onValueChange("Payment")`. */
	text: string
	/** The arguments. A call with no arguments has none. */
	detail?: JsonValue
}

/** A prop that holds a callback: `on`, then a capital letter. */
const CALLBACK = /^on[A-Z]/

// The wrapper of each callback, by the file, the component, and the path. A
// callback that keeps its identity keeps the identity of its wrapper, so the
// memos and the effects that read it do not run again.
const wrappers = new WeakMap<Callback, Map<string, Callback>>()

// The copy of each object or array that holds a callback, by the file, the
// component, and the path, with each callback in it wrapped. An object that
// keeps its identity keeps the identity of its copy, for the same reason. An
// object that holds no callback is its own copy.
const copies = new WeakMap<object, Map<string, object>>()

// The objects and the arrays that `label` reads now. A value that holds
// itself is its own copy, so the read stops.
const reading = new WeakSet<object>()

/**
 * The function that the plugin calls in the page at `file` for each value that
 * its JSX gives to a component. It gives the value with each `on…` callback in
 * it wrapped, so that each call writes a line of the component, such as `Tabs`
 * with the text `onValueChange("Payment")`. The callback can be the value, or
 * a property at any depth of a plain object or an array in the value, such as
 * `Grid` with the text `sort.onValueChange([…])`. The line cuts a long
 * argument, and the detail of the line holds the arguments in full. Any other
 * value goes through with no change. Each value also goes through with no
 * change while the debug tools do not run (`debug.ts`), except in the file of a
 * Controlled example, whose Actions show on each load ({@link logsEachLoad}),
 * and in a file that a Reset frame watches ({@link isWatched}). A call in a
 * watched file counts a change of the file, and writes a line only where the
 * Actions show.
 *
 * @param file - The file of the page in `pages/`.
 */
export function bindComponentEvents(file: string) {
	const always = logsEachLoad(file)

	/**
	 * @param name - The component, such as `Tabs` or `Chat.Prompt`.
	 * @param prop - The prop, such as `onValueChange`, or an empty string for a spread.
	 * @param value - The value of the prop, or the object of the spread.
	 */
	return <T>(name: string, prop: string, value: T): T =>
		always || isDebugging() || isWatched(file) ? (label({ file, name }, prop, value) as T) : value
}

/** The file of a page and the name of a component. */
type Origin = Pick<ComponentCall, 'file' | 'name'>

function label(origin: Origin, path: string, value: unknown): unknown {
	if (typeof value === 'function') {
		return CALLBACK.test(path.slice(path.lastIndexOf('.') + 1))
			? wrap(origin, path, value as Callback)
			: value
	}

	if (!isPlain(value) || reading.has(value)) return value

	return getOrCompute(
		getOrCompute(copies, value, () => new Map()),
		key(origin, path),
		() => {
			reading.add(value)

			try {
				return copy(value, (index, item) =>
					label(origin, typeof index === 'number' ? `${path}[${index}]` : join(path, index), item),
				)
			} finally {
				reading.delete(value)
			}
		},
	)
}

/** The key of a wrapper or a copy: the file, the component, and the path. */
function key({ file, name }: Origin, path: string): string {
	return `${file} ${name} ${path}`
}

/** The path of a property of the value at `path`. */
function join(path: string, key: string): string {
	return path === '' ? key : `${path}.${key}`
}

/**
 * A plain object or an array, which a page builds as a prop, such as the
 * `sort` of `Grid` or the items of a menu. A React element, a class instance,
 * and a `Set` are not plain.
 */
function isPlain(value: unknown): value is object {
	if (typeof value !== 'object' || value === null) return false

	if (Array.isArray(value)) return true

	const prototype = Object.getPrototypeOf(value)

	return (prototype === Object.prototype || prototype === null) && !('$$typeof' in value)
}

/**
 * A shallow copy of an object or an array with each property as `map` gives
 * it, or the value itself when `map` gives each property with no change.
 */
function copy(value: object, map: (key: string | number, item: unknown) => unknown): object {
	if (Array.isArray(value)) {
		const items = value.map((item, index) => map(index, item))

		return sameElements(items, value) ? value : items
	}

	const changes: Record<string, unknown> = {}

	let changed = false

	for (const [key, item] of Object.entries(value)) {
		const next = map(key, item)

		if (next === item) continue

		changes[key] = next

		changed = true
	}

	return changed ? { ...value, ...changes } : value
}

/** The callback, wrapped to write a line of the component on each call, and to count a change of a watched file. */
function wrap(origin: Origin, path: string, original: Callback): Callback {
	return getOrCompute(
		getOrCompute(wrappers, original, () => new Map()),
		key(origin, path),
		() =>
			function (this: unknown, ...args: unknown[]) {
				if (isWatched(origin.file)) markChange(origin.file)

				if (logsEachLoad(origin.file) || isDebugging()) addAction(toCall(origin, path, args))

				return Reflect.apply(original, this, args)
			},
	)
}

/** The line of a call of the callback at `path` with `args`. */
function toCall(origin: Origin, path: string, args: readonly unknown[]): ComponentCall {
	const texts = args.map(serialize)

	return {
		...origin,
		path,
		text: `${path}(${texts.map(cut).join(', ')})`,
		detail: args.length > 0 ? texts.map(parse) : undefined,
	}
}

/** The most characters of one argument in a line. A longer argument ends in `…`. */
export const ARGUMENT_LENGTH = 200

/**
 * An argument as JSON, with each event as its type, such as `<click>`, a set
 * as an array, and a map as an array of its entries. The event of a form
 * control also gives the state of the control, such as `<change: Weekly>`: the
 * `checked` of a checkbox, and the `value` of each other control. A date is
 * its local date and time, such as `2026-06-15T00:00:00`, and a file is its
 * name, such as `<File report.pdf>`.
 */
function serialize(value: unknown): string {
	try {
		return JSON.stringify(value, replace) ?? String(value)
	} catch {
		return Object.prototype.toString.call(value)
	}
}

/** An argument in a line: its JSON, cut to {@link ARGUMENT_LENGTH} characters. */
function cut(text: string): string {
	return text.length > ARGUMENT_LENGTH ? `${text.slice(0, ARGUMENT_LENGTH)}…` : text
}

/** An argument in the detail: the value of its JSON, or the text where the text is not JSON, such as `undefined`. */
function parse(text: string): JsonValue {
	try {
		return JSON.parse(text)
	} catch {
		return text
	}
}

function replace(this: Record<string, unknown>, key: string, item: unknown): unknown {
	// `JSON.stringify` gives the replacer the JSON of a date, so the date
	// comes from the holder.
	const held = this[key]

	if (held instanceof Date) return localDateTime(held)

	if (isEvent(item)) return eventText(item)

	if (item instanceof File) return `<File ${item.name}>`

	if (item instanceof Set || item instanceof Map) return [...item]

	return item
}

/** The form controls whose state an event gives, by the tag name. */
const CONTROLS = new Set(['INPUT', 'SELECT', 'TEXTAREA'])

/** The state of a form control that an event targets. */
type Control = { tagName: string; type?: string; checked?: boolean; value?: string }

/** The type of an event, and the state of the form control that it targets. */
function eventText(event: { type: string; target?: unknown }): string {
	const target = event.target as Partial<Control> | null | undefined

	if (typeof target?.tagName !== 'string' || !CONTROLS.has(target.tagName)) return `<${event.type}>`

	return `<${event.type}: ${target.type === 'checkbox' ? target.checked : target.value}>`
}

/** The local date and time of `date`, with no zone, such as `2026-06-15T00:00:00`. */
function localDateTime(date: Date): string {
	if (Number.isNaN(date.getTime())) return 'Invalid Date'

	const pad = (part: number, width = 2) => String(part).padStart(width, '0')

	return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** Whether a value is a DOM event, or the React event that holds one. */
function isEvent(value: unknown): value is { type: string; target?: unknown } {
	return (
		value instanceof Event ||
		(typeof value === 'object' &&
			value !== null &&
			(value as { nativeEvent?: unknown }).nativeEvent instanceof Event)
	)
}
