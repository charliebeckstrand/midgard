import { describe, expectTypeOf, it } from 'vitest'
import type { ButtonProps, ButtonVariants } from '../../components/button'
import type { IconButtonProps } from '../../components/icon-button'

describe('the variant of a Button', () => {
	// `flush` cancels the padding of an icon-only button, so a Button with a
	// label would show it as `bare`.
	it('leaves out flush on Button, and IconButton takes it', () => {
		expectTypeOf<NonNullable<ButtonProps['variant']>>().toEqualTypeOf<
			Exclude<NonNullable<ButtonVariants['variant']>, 'flush'>
		>()

		expectTypeOf<'flush'>().toExtend<NonNullable<IconButtonProps['variant']>>()
	})
})
