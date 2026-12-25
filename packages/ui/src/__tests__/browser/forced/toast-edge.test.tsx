import { useEffect, useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { Toast, ToastProvider, useToast } from '../../../components/toast'
import { getSlot, present, renderUI, waitFor } from '../../helpers'
import { measureBox, overhang } from '../../helpers/geometry/box'
import { eachAuthorScheme, showsOnCanvas } from '../helpers/forced-colors'

/** Shows one toast once. A strict-mode effect runs twice, and the ref keeps the count at one. */
function Fire() {
	const { toast } = useToast()

	const fired = useRef(false)

	useEffect(() => {
		if (fired.current) return

		fired.current = true

		toast({ title: 'Saved', duration: Infinity })
	}, [toast])

	return null
}

/**
 * The edge of a toast under forced colors (WCAG 1.4.11). Forced colors remove the
 * fill of the card, so its outline is its only edge. The stack is as wide as the
 * card and it scrolls, so it clips an outline outside the card.
 */
describe('toast edge under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it.each(['top', 'bottom', 'top-right', 'bottom-left'] as const)(
			'shows each side of the outline at %s',
			async (position) => {
				renderUI(
					<ToastProvider>
						<Fire />
						<Toast position={position} />
					</ToastProvider>,
				)

				const card = await waitFor(() => getSlot(document.body, 'alert'))

				const stack = present(card.closest('ol'), 'the stack')

				// The card slides in, so the test waits for it to come to rest.
				await waitFor(() => {
					const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(card)

					expect(outlineStyle).toBe('solid')

					const reach = Number.parseFloat(outlineWidth) + Number.parseFloat(outlineOffset)

					// The outline lies on the edge of the card, not over its content.
					expect(reach).toBe(0)

					const { top, right, bottom, left } = overhang(measureBox(card), measureBox(stack))

					for (const side of [top, right, bottom, left]) {
						expect(side + reach).toBeLessThanOrEqual(0)
					}
				})

				// The read adds a probe to the page, and `waitFor` runs again on each
				// change of the page, so the read is outside the wait.
				expect(showsOnCanvas(getComputedStyle(card).outlineColor)).toBe(true)
			},
		)
	})
})
