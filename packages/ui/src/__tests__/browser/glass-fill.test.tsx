import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cdp } from 'vitest/browser'
import { glassFill, glassSurfaces, surfaceFill } from './helpers/glass-boxes'
import { holdRootClass } from './helpers/root-state'

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

/**
 * A glass surface has no fill, and when the reader asks for less transparency,
 * it paints the opaque surface fill of its mode. A child that paints the
 * `--surface-fill` of the glass, as a sticky Grid cell does, paints the same
 * fill. The forced half is
 * `browser/forced/glass-fill.test.tsx`.
 */
describe('glass and prefers-reduced-transparency (real browser)', () => {
	describe.each(['light', 'dark'] as const)('in %s', (mode) => {
		it.each(glassSurfaces)('paints no fill on the %s by default', (name) => {
			holdRootClass('surfaces-glass')

			if (mode === 'dark') holdRootClass('dark')

			expect(glassFill(name)).toEqual({ box: TRANSPARENT, child: TRANSPARENT })
		})

		describe('when the reader asks for less transparency', () => {
			const transparency = (value: string) =>
				cdp().send('Emulation.setEmulatedMedia', {
					features: [{ name: 'prefers-reduced-transparency', value }],
				})

			beforeAll(() => transparency('reduce'))

			afterAll(() => transparency(''))

			it.each(glassSurfaces)('paints the surface fill on the %s', (name) => {
				holdRootClass('surfaces-glass')

				if (mode === 'dark') holdRootClass('dark')

				const surface = surfaceFill()

				expect(surface).not.toBe(TRANSPARENT)

				expect(glassFill(name)).toEqual({ box: surface, child: surface })
			})
		})
	})
})
