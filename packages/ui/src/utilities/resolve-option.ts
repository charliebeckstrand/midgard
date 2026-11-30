/**
 * Reads a feature prop of the form `boolean | <Owner><Feature>Options`
 * (CONVENTIONS §4.9). A component reads each such prop through this function,
 * and does not write its own check of the type.
 *
 * @param value - The prop. `true` turns the feature on with the defaults. An
 * object turns the feature on, and each key that it sets replaces the default.
 * A key with the value `undefined` keeps the default. `false`, `null`, and
 * `undefined` turn the feature off. A component that has the feature on by
 * default gives the prop the default `true` before the call.
 * @param defaults - The value of each option that the prop does not set. For
 * `true`, the function returns this object, so a module constant keeps the
 * result stable between renders.
 * @returns The merged options, or `null` when the feature is off.
 */
export function resolveOption<T extends object, D extends T>(
	value: boolean | T | null | undefined,
	defaults: D,
): (T & D) | null {
	if (value === true) return defaults

	if (!value) return null

	const merged = { ...defaults } as Record<string, unknown>

	for (const [key, option] of Object.entries(value)) {
		if (option !== undefined) merged[key] = option
	}

	return merged as T & D
}
