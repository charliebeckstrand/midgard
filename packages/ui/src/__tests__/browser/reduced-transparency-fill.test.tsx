import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cdp } from 'vitest/browser'
import { omote } from '../../recipes/kiso/omote'
import { classNames } from '../helpers/class-stops'
import { holdRootClass } from './helpers/root-state'

/**
 * The flat popover fill and the scrims of a modal (real paint). They are
 * translucent, and when the reader asks for less transparency
 * (`prefers-reduced-transparency`), each paints its color opaque. The glass
 * half is `browser/glass-fill.test.tsx`. jsdom compiles no Tailwind, so only a
 * real browser reads the fill back.
 */
const fills = {
	popover: omote.popover,
	'modal scrim': omote.backdrop.base,
	'scrim behind a glass panel': omote.backdrop.axis.glass,
	'scrim behind a flat panel': omote.backdrop.axis.flat,
} as const

const names = Object.keys(fills) as (keyof typeof fills)[]

/** Renders a box with the classes of the fill `name`, and gives its computed fill. The box goes before the function returns. */
function paint(name: keyof typeof fills): string {
	const box = document.createElement('div')

	box.className = classNames([fills[name]]).join(' ')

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

describe('translucent fills and prefers-reduced-transparency (real browser)', () => {
	describe.each(['light', 'dark'] as const)('in %s', (mode) => {
		describe.each([false, true])('with glass surfaces %s', (glass) => {
			const hold = () => {
				if (glass) holdRootClass('surfaces-glass')

				if (mode === 'dark') holdRootClass('dark')
			}

			it.each(names)('paints the %s translucent by default', (name) => {
				hold()

				expect(readAlpha(paint(name))).toBeLessThan(1)
			})

			describe('when the reader asks for less transparency', () => {
				const transparency = (value: string) =>
					cdp().send('Emulation.setEmulatedMedia', {
						features: [{ name: 'prefers-reduced-transparency', value }],
					})

				beforeAll(() => transparency('reduce'))

				afterAll(() => transparency(''))

				it.each(names)('paints the %s opaque', (name) => {
					hold()

					expect(readAlpha(paint(name))).toBe(1)
				})
			})
		})
	})
})
