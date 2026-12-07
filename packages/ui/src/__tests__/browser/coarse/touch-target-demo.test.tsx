import { describe, expect, it } from 'vitest'
import HitAreas from '../../../docs/pages/primitives/touch-target/hit-areas'
import { renderUI } from '../../helpers'

/**
 * The hit areas of the TouchTarget demo of the docs, on a touch screen. The
 * Pointer control sets the floor of each hit area, so the demo shows the fine
 * floor also on a touch screen. The row tiles at each pointer, so each hit
 * area is as wide as the pitch of the row.
 */
describe('TouchTarget demo on a coarse pointer (real browser)', () => {
	/** The box of the first hit area of the demo. */
	const firstHitArea = (container: HTMLElement) => {
		const span = container.querySelector('[data-slot=touch-target]')

		if (!span) throw new Error('The demo has no hit area')

		return span.getBoundingClientRect()
	}

	it.each([
		['fine', 44, 24],
		['coarse', 44, 44],
	] as const)(
		'gives each hit area the %s floor and the width of the pitch',
		(pointer, width, height) => {
			const { container } = renderUI(<HitAreas pointer={pointer} />)

			const box = firstHitArea(container)

			expect(box.width).toBe(width)

			expect(box.height).toBe(height)
		},
	)
})
