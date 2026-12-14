import type { ComponentProps } from 'react'
import { describe, expectTypeOf, it } from 'vitest'
import type { BadgeRemovable, BadgeRemovableProps, BadgeVariants } from '../../components/badge'

describe('BadgeRemovable', () => {
	it('takes each color of the Badge axis, the extended hues included', () => {
		expectTypeOf<BadgeRemovableProps['color']>().toEqualTypeOf<BadgeVariants['color']>()
	})

	it('takes no props for the remove button but its ref', () => {
		expectTypeOf<ComponentProps<typeof BadgeRemovable>>().not.toHaveProperty('removeProps')

		expectTypeOf<ComponentProps<typeof BadgeRemovable>>().toHaveProperty('removeRef')
	})
})
