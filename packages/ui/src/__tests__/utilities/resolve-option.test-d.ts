import { describe, expectTypeOf, it } from 'vitest'
import { resolveOption } from '../../utilities/resolve-option'

type ClearableOptions = { label?: string; tooltip?: boolean }

declare const clearable: boolean | ClearableOptions | undefined

describe('resolveOption', () => {
	it('makes each key with a default necessary in the result', () => {
		const options = resolveOption(clearable, { label: 'Clear' })

		expectTypeOf(options).toEqualTypeOf<(ClearableOptions & { label: string }) | null>()

		expectTypeOf(options?.label).toEqualTypeOf<string | undefined>()
	})

	it('takes no default that the options type does not have', () => {
		// @ts-expect-error `size` is not an option of the feature.
		resolveOption(clearable, { size: 1 })
	})
})
