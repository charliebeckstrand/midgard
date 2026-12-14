import { describe, expectTypeOf, it } from 'vitest'
import type { BadgeRemovableProps, BadgeVariants } from '../../components/badge'

describe('BadgeRemovable', () => {
	it('takes each color of the Badge axis, the extended hues included', () => {
		expectTypeOf<BadgeRemovableProps['color']>().toEqualTypeOf<BadgeVariants['color']>()
	})
})
