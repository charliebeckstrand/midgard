import { createEmitter } from '../../../utilities/emitter.ts'
import type { Field, Value, Values } from './example-playground-fields.ts'

// The address of a page holds the value of each field of its playground that
// the reader changed, as `?variant=outline&size=lg`. A link to that address
// thus opens the playground in the same state. A field at its start has no
// parameter, so the address holds only the changes. A page shows one
// playground, so a parameter is the name of its prop.

/**
 * The text of `value` in the address. An omitted value is empty, a value for
 * each breakpoint is its JSON, and a literal is its text, as `lg`, `true`, or
 * `60`.
 */
export function formatSearchValue(value: Value | undefined): string {
	if (value === undefined) return ''

	return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

/**
 * The value of `field` that `text` gives, or `null` when `text` is no value of
 * the field. An empty text omits the prop. A choice field takes the option
 * whose text is `text`, and a number field takes a finite number.
 */
function parseSearchValue(field: Field, text: string): Value | undefined | null {
	if (text === '') return undefined

	if (field.kind === 'choice') {
		return field.values.find((option) => formatSearchValue(option) === text) ?? null
	}

	if (field.kind === 'text') return text

	const value = Number(text)

	return Number.isFinite(value) ? value : null
}

/**
 * The value of each field that `search` gives. A parameter that is no value of
 * its field gives nothing, so its field keeps its start. A parameter with no
 * field, such as `debug`, gives nothing.
 */
export function readPicks(fields: readonly Field[], search: URLSearchParams): Values {
	return Object.fromEntries(
		fields.flatMap((field) => {
			const text = search.get(field.name)

			if (text === null) return []

			const value = parseSearchValue(field, text)

			return value === null ? [] : [[field.name, value] as const]
		}),
	)
}

/**
 * The parameters of `search`, with a parameter for each field of `fields`
 * whose value is not its start. A field at its start has no parameter. A
 * parameter with no field stays.
 *
 * @param starts - The start of each field, by the name of the prop.
 */
function buildSearch(
	search: URLSearchParams,
	fields: readonly Field[],
	values: Values,
	starts: Values,
): URLSearchParams {
	const next = new URLSearchParams(search)

	for (const { name } of fields) {
		const text = formatSearchValue(values[name])

		if (text === formatSearchValue(starts[name])) next.delete(name)
		else next.set(name, text)
	}

	return next
}

// Each replace of the search notifies the readers of the address.
const searchChanges = createEmitter()

/** Adds `listener`, which runs after each replace of the search, and returns the call that removes it. */
export const subscribeSearch = searchChanges.subscribe

/** The search of the address of the window, the client snapshot of {@link subscribeSearch}. */
export function readSearch(): string {
	return window.location.search
}

/**
 * The search of the server and of the hydration render: none, because the
 * build renders each page with no address.
 */
export function readServerSearch(): string {
	return ''
}

/**
 * Replaces the address of the entry of the history that shows with the
 * parameters of `values` ({@link buildSearch}), and notifies the readers. The
 * router does not navigate, so the event of a pick renders at once, and the
 * page keeps its scroll, its focus, and its hash. The state of the entry
 * stays, so the router finds the entry with its key after Back and Forward.
 * Back thus leaves the page.
 */
export function replaceSearch(fields: readonly Field[], values: Values, starts: Values): void {
	const url = new URL(window.location.href)

	url.search = buildSearch(url.searchParams, fields, values, starts).toString()

	window.history.replaceState(window.history.state, '', url)

	searchChanges.emit()
}
