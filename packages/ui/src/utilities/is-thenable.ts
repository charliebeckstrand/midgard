/**
 * Whether a value is a promise, by the thenable rule of Promises/A+: an object
 * or a function with a `then` method. React reads a promise by the same rule.
 */
export function isThenable(value: unknown): value is PromiseLike<unknown> {
	return value != null && typeof (value as { then?: unknown }).then === 'function'
}
