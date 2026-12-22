import { describe, expect, it } from 'vitest'
import { cn } from '../../../core/cn'
import { omote } from '../../../recipes/kiso/omote'
import { getSlot, renderUI } from '../../helpers'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The popover surface under forced colors. Forced colors keep the alpha of an authored fill, so
 * the translucent fill of the popover let the page behind show through its text. The fill thus
 * takes a full alpha.
 */
describe('popover surface under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('paints an opaque Canvas', () => {
			const { container } = renderUI(<div data-slot="surface" className={cn(omote.popover)} />)

			expect(getComputedStyle(getSlot(container, 'surface')).backgroundColor).toBe(
				systemColor('Canvas'),
			)
		})
	})
})
