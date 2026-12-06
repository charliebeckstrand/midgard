/** Whether a value is a plain object, which JSON gives for `{}`. */
export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Whether a value is a plain object: its prototype is `Object.prototype` or
 * `null`. A list, a date, a map, and an instance of a class are not.
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object') return false

	const prototype = Object.getPrototypeOf(value)

	return prototype === null || prototype === Object.prototype
}
