import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cdp } from 'vitest/browser'
import { omote } from '../../recipes/kiso/omote'
import { classNames } from '../helpers/class-stops'
import { holdRootClass } from './helpers/root-state'

/**
 * The flat popover fill (real paint). It is translucent, and when the reader
 * asks for less transparency (`prefers-reduced-transparency`), it paints its
 * color opaque. The glass half is `browser/glass-fill.test.tsx`. jsdom compiles
 * no Tailwind, so only a real browser reads the fill back.
 */

/** Renders a box with the popover chrome, and gives its computed fill. The box goes before the function returns. */
function paint(): string {
	const box = document.createElement('div')

	box.className = classNames([omote.popover]).join(' ')

	document.body.append(box)

	const fill = getComputedStyle(box).backgroundColor

	box.remove()

	return fill
}

/** The alpha of a computed color, 1 when the color has no alpha. */
function readAlpha(color: string): number {
	const alpha = color.match(/\/\s*([\d.]+)\s*\)$/) ?? color.match(/rgba\([^)]*,\s*([\d.]+)\)$/)

	return alpha ? Number(alpha[1]) : 1
}

describe('popover fill and prefers-reduced-transparency (real browser)', () => {
	describe.each(['light', 'dark'] as const)('in %s', (mode) => {
		it('paints the popover translucent by default', () => {
			if (mode === 'dark') holdRootClass('dark')

			expect(readAlpha(paint())).toBeLessThan(1)
		})

		describe('when the reader asks for less transparency', () => {
			const transparency = (value: string) =>
				cdp().send('Emulation.setEmulatedMedia', {
					features: [{ name: 'prefers-reduced-transparency', value }],
				})

			beforeAll(() => transparency('reduce'))

			afterAll(() => transparency(''))

			it('paints the popover opaque', () => {
				if (mode === 'dark') holdRootClass('dark')

				expect(readAlpha(paint())).toBe(1)
			})
		})
	})
})
