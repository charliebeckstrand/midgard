import { describe, expectTypeOf, it } from 'vitest'
import type { AvatarProps } from '../../components/avatar'
import type { PaletteColor } from '../../core/recipe'

describe('Avatar', () => {
	it('takes a palette color, not any string', () => {
		expectTypeOf<AvatarProps['color']>().toEqualTypeOf<PaletteColor | undefined>()
	})
})
