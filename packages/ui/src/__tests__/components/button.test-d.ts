import { describe, expectTypeOf, it } from 'vitest'
import type { ButtonProps, ButtonVariants } from '../../components/button'

describe('the variant of a Button', () => {
	it('takes each variant of the recipe, flush included', () => {
		expectTypeOf<ButtonProps['variant']>().toEqualTypeOf<ButtonVariants['variant']>()

		expectTypeOf<'flush'>().toExtend<NonNullable<ButtonProps['variant']>>()
	})
})
