import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cdp } from 'vitest/browser'
import { glassFill, glassSurfaces } from './helpers/glass-boxes'
import { holdRootClass } from './helpers/root-state'

/** The opaque surface fill of each mode (`omote.bg.surface`), as a computed color. */
function surfaceFill(): string {
	const box = document.createElement('div')

	box.className = 'bg-white dark:bg-zinc-900'

	document.body.append(box)

	const fill = getComputedStyle(box).backgroundColor

	box.remove()

	return fill
}

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

/**
 * A glass surface has no fill, and when the reader asks for less transparency,
 * it paints the opaque surface fill of its mode. The forced half is
 * `browser/forced/glass-fill.test.tsx`.
 */
describe('glass and prefers-reduced-transparency (real browser)', () => {
	describe.each(['light', 'dark'] as const)('in %s', (mode) => {
		it.each(glassSurfaces)('paints no fill on the %s by default', (name) => {
			holdRootClass('surfaces-glass')

			if (mode === 'dark') holdRootClass('dark')

			expect(glassFill(name)).toBe(TRANSPARENT)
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

				const fill = glassFill(name)

				expect(fill).not.toBe(TRANSPARENT)

				expect(fill).toBe(surfaceFill())
			})
		})
	})
})
