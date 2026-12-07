import { describe, expect, it } from 'vitest'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'
import { glassFill, glassSurfaces } from '../helpers/glass-boxes'
import { holdRootClass } from '../helpers/root-state'

/**
 * Under forced colors, each glass surface paints `Canvas`. Forced colors keep
 * the alpha of an authored fill, so a transparent fill stays transparent, and
 * the content behind the glass shows through it. The fine half is
 * `browser/glass-reduced-transparency.test.tsx`, where the glass has no fill.
 */
describe('glass under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it.each(glassSurfaces)('paints Canvas on the %s', (name) => {
			holdRootClass('surfaces-glass')

			expect(glassFill(name)).toBe(systemColor('Canvas'))
		})
	})
})
