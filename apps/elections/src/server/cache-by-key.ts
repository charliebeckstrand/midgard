/**
 * Gives a function that builds each value once and keeps it by its key. It is
 * for data from the atlases, which changes only with a release of the app.
 *
 * @param key - The key of an input, unique for each value.
 * @param build - Builds the value of an input.
 */
export function cacheByKey<Input, Value>(
	key: (input: Input) => string,
	build: (input: Input) => Value,
): (input: Input) => Value {
	const values = new Map<string, Value>()

	return (input) => {
		const id = key(input)

		const cached = values.get(id)

		if (cached !== undefined) return cached

		const value = build(input)

		values.set(id, value)

		return value
	}
}
