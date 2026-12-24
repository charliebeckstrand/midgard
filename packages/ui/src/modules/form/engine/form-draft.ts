// The text form of a draft. JSON holds plain values, and a tag holds each
// value that JSON loses: `{ $date }` a `Date`, `{ $undefined }` a cleared
// value, and `{ $object }` a record whose own keys start with `$`.

/** The mark for a value that text cannot hold, such as a `File`. */
const UNSUPPORTED: unique symbol = Symbol('unsupported')

function isPlainObject(value: object): value is Record<string, unknown> {
	const prototype = Object.getPrototypeOf(value)

	return prototype === Object.prototype || prototype === null
}

/** Encodes a list, or gives `UNSUPPORTED` when text cannot hold one of its items. */
function encodeList(values: readonly unknown[]): unknown {
	const items = values.map(encodeValue)

	return items.includes(UNSUPPORTED) ? UNSUPPORTED : items
}

/** Encodes a plain object, or gives `UNSUPPORTED` when text cannot hold one of its values. */
function encodeRecord(record: Record<string, unknown>): unknown {
	const entries = Object.entries(record).map(([key, value]) => [key, encodeValue(value)] as const)

	if (entries.some(([, value]) => value === UNSUPPORTED)) return UNSUPPORTED

	const encoded = Object.fromEntries(entries)

	return entries.some(([key]) => key.startsWith('$')) ? { $object: encoded } : encoded
}

function encodeValue(value: unknown): unknown {
	if (value === undefined) return { $undefined: true }

	if (value === null || typeof value === 'string' || typeof value === 'boolean') return value

	if (typeof value === 'number') return Number.isFinite(value) ? value : UNSUPPORTED

	if (typeof value !== 'object') return UNSUPPORTED

	// `getTime` gives `NaN` for an invalid date, and JSON writes it as `null`.
	if (value instanceof Date) return { $date: value.getTime() }

	if (Array.isArray(value)) return encodeList(value)

	return isPlainObject(value) ? encodeRecord(value) : UNSUPPORTED
}

function decodeRecord(record: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, decodeValue(value)]))
}

function decodeValue(value: unknown): unknown {
	if (value === null || typeof value !== 'object') return value

	if (Array.isArray(value)) return value.map(decodeValue)

	const record = value as Record<string, unknown>

	if ('$undefined' in record) return undefined

	if ('$date' in record) return new Date((record.$date as number | null) ?? Number.NaN)

	if ('$object' in record) return decodeRecord(record.$object as Record<string, unknown>)

	return decodeRecord(record)
}

/**
 * Gives the text of a draft that holds `values`. It leaves out each field
 * whose value text cannot hold in full, such as a list with a `File` in it.
 *
 * @returns The text, or `null` when no field stays.
 * @internal
 */
export function encodeDraft(values: Record<string, unknown>): string | null {
	const entries = Object.entries(values)
		.map(([name, value]) => [name, encodeValue(value)] as const)
		.filter(([, value]) => value !== UNSUPPORTED)

	return entries.length > 0 ? JSON.stringify(Object.fromEntries(entries)) : null
}

/**
 * Gives the values of a draft from its text, by field name.
 *
 * @returns The values, or `null` when the text is not a draft.
 * @internal
 */
export function decodeDraft(text: string): Record<string, unknown> | null {
	try {
		const draft: unknown = JSON.parse(text)

		if (draft === null || typeof draft !== 'object' || Array.isArray(draft)) return null

		return decodeRecord(draft as Record<string, unknown>)
	} catch {
		return null
	}
}
