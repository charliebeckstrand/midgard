/**
 * Whether two lists hold the same items in the same order, by reference.
 * `undefined` matches only `undefined`.
 */
export function sameElements<T>(a: readonly T[] | undefined, b: readonly T[] | undefined): boolean {
	if (a === b) return true

	if (a === undefined || b === undefined || a.length !== b.length) return false

	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return false
	}

	return true
}

/** Whether two sets hold the same members, in any order. */
export function sameMembers<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
	if (a === b) return true

	if (a.size !== b.size) return false

	for (const member of a) if (!b.has(member)) return false

	return true
}

/**
 * Whether two sets that can be absent hold the same members. Two absent sets
 * are the same, and an absent set differs from each set.
 */
export function sameOptionalMembers<T>(
	a: ReadonlySet<T> | undefined,
	b: ReadonlySet<T> | undefined,
): boolean {
	return a === b || (a !== undefined && b !== undefined && sameMembers(a, b))
}

/**
 * Whether two plain objects hold the same own fields, each the same by
 * reference. A field set to `undefined` and a field that is absent differ.
 */
export function sameFields(a: object, b: object | undefined): boolean {
	if (a === b) return true

	if (b === undefined) return false

	const keys = Object.keys(a)

	if (keys.length !== Object.keys(b).length) return false

	const left = a as Record<string, unknown>

	const right = b as Record<string, unknown>

	return keys.every((key) => Object.hasOwn(right, key) && left[key] === right[key])
}

/**
 * Whether two lists hold items with the same fields in the same order. Each
 * item is a plain object, and its fields compare by reference, one level deep.
 * A new list literal with the same entries thus matches the list before it.
 * `undefined` matches only `undefined`.
 */
export function sameFieldElements<T extends object>(
	a: readonly T[] | undefined,
	b: readonly T[] | undefined,
): boolean {
	if (a === b) return true

	if (a === undefined || b === undefined || a.length !== b.length) return false

	return a.every((item, index) => sameFields(item, b[index]))
}

/**
 * Whether two values are the same one level deep. Two lists compare by
 * {@link sameElements}, and two plain objects compare by {@link sameFields}.
 * Each other value compares by `Object.is`, so two dates or two maps match
 * only when they are the same object.
 */
export function sameShallow(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true

	if (Array.isArray(a) && Array.isArray(b)) return sameElements(a, b)

	return isPlainObject(a) && isPlainObject(b) && sameFields(a, b)
}

function isPlainObject(value: unknown): value is object {
	if (typeof value !== 'object' || value === null) return false

	const prototype = Object.getPrototypeOf(value)

	return prototype === Object.prototype || prototype === null
}
