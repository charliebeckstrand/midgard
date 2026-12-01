import { describe, expectTypeOf, it } from 'vitest'
import type { FormFiltersRowProps } from '../../modules/form'

describe('FormFiltersRow props', () => {
	it('leaves out the attributes that the scroll region of a rail writes', () => {
		expectTypeOf<FormFiltersRowProps>().not.toHaveProperty('role')

		expectTypeOf<FormFiltersRowProps>().not.toHaveProperty('tabIndex')

		expectTypeOf<FormFiltersRowProps>().not.toHaveProperty('aria-label')

		expectTypeOf<FormFiltersRowProps>().not.toHaveProperty('aria-labelledby')

		expectTypeOf<FormFiltersRowProps>().toHaveProperty('aria-describedby')
	})
})
