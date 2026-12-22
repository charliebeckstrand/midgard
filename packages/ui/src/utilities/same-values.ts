import { isPlainObject } from './is-record'

/** Element-wise {@link sameValues} over two arrays. @internal */
function sameArrays(a: unknown[], b: unknown[]): boolean {
	return a.length === b.length && a.every((item, i) => sameValues(item, b[i]))
}

/** Key-wise {@link sameValues} over two plain objects. @internal */
function samePlainObjects(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
	const aKeys = Object.keys(a)
	const bKeys = Object.keys(b)

	return (
		aKeys.length === bKeys.length &&
		aKeys.every((key) => Object.hasOwn(b, key) && sameValues(a[key], b[key]))
	)
}

/**
 * Whether two values that a user edits are the same. An example is the value of
 * a form field or of a grid cell, and the value that it had. It compares by
 * reference first. It then compares a `Date`, a plain array, and a plain
 * object by structure. A `File`, a `Map`, a `Set`, and a class instance match
 * by reference only.
 *
 * @internal
 */
export function sameValues(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true

	if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime()

	if (Array.isArray(a) && Array.isArray(b)) return sameArrays(a, b)

	if (isPlainObject(a) && isPlainObject(b)) return samePlainObjects(a, b)

	return false
}
