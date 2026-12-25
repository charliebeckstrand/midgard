import { encodePathSegment, isBranch } from './json-tree-utilities'
import type { JsonValue } from './types'

/** What a copy of one row of a {@link JsonTree} gives. @internal */
export type JsonTreeCopyTarget = {
	value: JsonValue
	/** The path of the value in `data`, as JavaScript reads it. It is empty for the root. */
	path: string
}

/** A key that JavaScript reads after a dot. */
const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u

/** One segment of a node path after its separator, with each escape of `encodePathSegment`. */
const PATH_SEGMENT = /\.((?:\\.|[^\\.])*)/gs

/**
 * Finds the value at a node path, and writes the path as JavaScript reads it,
 * such as `items[0].name`. A key that is not an identifier goes in brackets, as
 * `["my key"]`. The root key names the tree and is not in `data`, so it is not
 * in the path.
 *
 * @param data - The value of the tree.
 * @param rootKey - The root key of the tree.
 * @param nodePath - The path of a row, from `joinPath`.
 * @returns Null when `data` holds no value at the path. The row of a value that
 * left `data` stays in the DOM until its exit ends.
 * @internal
 */
export function findCopyTarget(
	data: JsonValue,
	rootKey: string | undefined,
	nodePath: string,
): JsonTreeCopyTarget | null {
	const root = encodePathSegment(rootKey ?? '$')

	let value = data

	let path = ''

	for (const [, segment = ''] of nodePath.slice(root.length).matchAll(PATH_SEGMENT)) {
		const key = segment.replace(/\\(.)/gs, '$1')

		if (!isBranch(value) || !Object.hasOwn(value, key)) return null

		if (Array.isArray(value)) path += `[${key}]`
		else if (!IDENTIFIER.test(key)) path += `[${JSON.stringify(key)}]`
		else path += path === '' ? key : `.${key}`

		value = (value as Record<string, JsonValue>)[key] as JsonValue
	}

	return { value, path }
}

/**
 * The text that a copy of a value gives. An object or an array gives formatted
 * JSON. A scalar gives its plain text, so a string has no quotes.
 *
 * @internal
 */
export function copyValueText(value: JsonValue): string {
	return isBranch(value) ? JSON.stringify(value, null, 2) : String(value)
}
