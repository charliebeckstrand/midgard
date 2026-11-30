import { resolveOption } from '../../../../utilities/resolve-option'
import type { GridColumnManagerOptions, GridPreferences } from '../../grid-data-types'

/** The column manager takes no option that it must fill in. @internal */
const NO_MANAGER_OPTIONS: GridColumnManagerOptions = {}

/**
 * Seeds the `defaultValue` of a column binding from a `preferences` value. An
 * explicit `value` or `defaultValue` of the consumer wins over the seed. A
 * seed of `undefined` leaves the binding as it is.
 *
 * @remarks
 * `Object.assign` types the result as the binding, and a spread does not.
 *
 * @internal
 */
export function seedDefault<C extends { value?: unknown; defaultValue?: unknown }>(
	config: C | undefined,
	seed: C['defaultValue'],
): C | undefined {
	if (seed === undefined || config?.value !== undefined || config?.defaultValue !== undefined) {
		return config
	}

	return Object.assign({}, config, { defaultValue: seed })
}

/**
 * Seeds {@link GridColumnManagerOptions.defaultHidden} from `preferences.hidden`,
 * unless the consumer bound visibility. Flattens the `columnManager={false}` off
 * switch to `undefined` on the way through. The seed still applies to an off
 * manager: `preferences.hidden` then hides its columns, and no manager can show
 * them again.
 *
 * @internal
 */
export function seedColumnManager(
	config: boolean | GridColumnManagerOptions | undefined,
	preferences: GridPreferences | undefined,
): GridColumnManagerOptions | undefined {
	const manager = resolveOption(config ?? true, NO_MANAGER_OPTIONS) ?? undefined

	const hidden = preferences?.hidden

	if (
		hidden === undefined ||
		manager?.hidden !== undefined ||
		manager?.defaultHidden !== undefined
	) {
		return manager
	}

	return { ...manager, defaultHidden: new Set(hidden) }
}
