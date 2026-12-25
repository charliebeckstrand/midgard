import { useEffect, useRef } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import type { ToastPosition } from '../../components/toast'
import { Toast, ToastProvider, useToast } from '../../components/toast'
import type { DensityStep } from '../../core/density'
import { densitySteps } from '../../core/density'
import { present, renderUI, waitFor } from '../helpers'
import { holdRoot } from './helpers/root-state'

/** The space between two stacked toasts at each root step: the `sm` stop of `dan.gap.scale`. */
const GAP_PX: Record<DensityStep, number> = { xs: 4, sm: 6, md: 8, lg: 10, xl: 12 }

/** The width of a toast card at each root step: `dan.size.toast.width`. */
const WIDTH_PX: Record<DensityStep, number> = { xs: 256, sm: 288, md: 320, lg: 352, xl: 384 }

/** Shows two toasts once. A strict-mode effect runs twice, and the ref keeps the count at two. */
function Fire() {
	const { toast } = useToast()

	const fired = useRef(false)

	useEffect(() => {
		if (fired.current) return

		fired.current = true

		toast({ title: 'First', duration: Infinity })

		toast({ title: 'Second', duration: Infinity })
	}, [toast])

	return null
}

/**
 * The gap between two toasts and the width of each card step with the root
 * density, as the padding and the text of each card do. A card at a full edge
 * fills the stack. Rides the real browser
 * because jsdom loads no stylesheet.
 */
describe('Toast density (real browser)', () => {
	// The positions apply from the `sm` breakpoint up.
	beforeAll(() => page.viewport(960, 640))

	function renderStack(step: DensityStep, position: ToastPosition = 'top-right') {
		holdRoot(step)

		renderUI(
			<ToastProvider>
				<Fire />
				<Toast position={position} />
			</ToastProvider>,
		)
	}

	it.each(densitySteps)('steps the gap between two toasts at the %s root step', async (step) => {
		renderStack(step)

		// The cards slide in, so the test waits for the stack to come to rest.
		await waitFor(() => {
			const cards = [...document.querySelectorAll<HTMLElement>('[data-slot="alert"]')]

			expect(cards).toHaveLength(2)

			const [upper, lower] = cards
				.map((card) => card.getBoundingClientRect())
				.sort((a, b) => a.top - b.top)

			expect((lower?.top ?? 0) - (upper?.bottom ?? 0)).toBeCloseTo(GAP_PX[step], 1)
		})
	})

	it.each(densitySteps)('steps the width of a card at the %s root step', async (step) => {
		renderStack(step)

		await waitFor(() => {
			const cards = [...document.querySelectorAll<HTMLElement>('[data-slot="alert"]')]

			expect(cards).toHaveLength(2)

			for (const card of cards) {
				expect(card.getBoundingClientRect().width).toBeCloseTo(WIDTH_PX[step], 1)
			}
		})
	})

	it.each(['top', 'bottom'] as const)(
		'fills the stack with each card at the %s edge',
		async (edge) => {
			renderStack('md', edge)

			await waitFor(() => {
				const cards = [...document.querySelectorAll<HTMLElement>('[data-slot="alert"]')]

				expect(cards).toHaveLength(2)

				for (const card of cards) {
					const stack = present(card.closest('ol'), 'the stack')

					expect(stack.clientWidth).toBeGreaterThan(WIDTH_PX.md)

					expect(card.getBoundingClientRect().width).toBeCloseTo(stack.clientWidth, 1)
				}
			})
		},
	)
})
