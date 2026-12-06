import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Placeholder } from '../../components/placeholder'
import { getSlot, renderUI } from '../helpers'

/**
 * A placeholder takes the fill of the nearest `data-skeleton` mark: its own mark, else the mark
 * of its nearest marked ancestor.
 *
 * The first selector of the `aurora` fill read any `aurora` ancestor. A `solid` mark between that
 * ancestor and the placeholder had no effect, so a `solid` region in an `aurora` layout showed the
 * rainbow fill.
 *
 * Rides the real browser because the claim is a computed one: jsdom loads no stylesheet.
 */
describe('the fill of a placeholder (real browser)', () => {
	function hasAurora(element: ReactElement) {
		const { container } = renderUI(element)

		const ring = getComputedStyle(getSlot(container, 'placeholder'), '::before')

		return ring.backgroundImage.includes('conic-gradient')
	}

	it('takes the aurora fill of a marked ancestor', () => {
		expect(
			hasAurora(
				<div data-skeleton="aurora">
					<Placeholder />
				</div>,
			),
		).toBe(true)
	})

	it('keeps the gray fill under a solid mark inside an aurora mark', () => {
		expect(
			hasAurora(
				<div data-skeleton="aurora">
					<div data-skeleton="solid">
						<Placeholder />
					</div>
				</div>,
			),
		).toBe(false)
	})

	it('takes the aurora fill under an aurora mark inside a solid mark', () => {
		expect(
			hasAurora(
				<div data-skeleton="solid">
					<div data-skeleton="aurora">
						<Placeholder />
					</div>
				</div>,
			),
		).toBe(true)
	})

	it('keeps its own solid variant inside an aurora mark', () => {
		expect(
			hasAurora(
				<div data-skeleton="aurora">
					<Placeholder variant="solid" />
				</div>,
			),
		).toBe(false)
	})

	it('keeps the box of the gray fill, so a box sized by its padding does not grow', () => {
		const { container } = renderUI(
			<>
				<Placeholder className="h-auto py-2" />
				<div data-skeleton="aurora">
					<Placeholder className="h-auto py-2" />
				</div>
			</>,
		)

		const [solid, aurora] = container.querySelectorAll('[data-slot="placeholder"]')

		expect(aurora?.getBoundingClientRect().height).toBe(solid?.getBoundingClientRect().height)
	})
})
