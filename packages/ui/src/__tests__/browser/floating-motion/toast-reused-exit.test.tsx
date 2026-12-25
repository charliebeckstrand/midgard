import { useEffect } from 'react'
import { describe, expect, it } from 'vitest'
import { Toast, ToastProvider, useToast } from '../../../components/toast'
import type { ToastContextValue } from '../../../components/toast/context'
import { act, fireEvent, present, renderUI, screen, waitFor } from '../../helpers'
import { hasIntermediate, sampleTravel, sampleUntil } from '../helpers/sample'

/**
 * Toasts that leave, with real exits (real Motion). The jsdom Motion mock ends
 * an exit at once, so only this project holds a toast in its exit.
 * `../reduced-motion/toast-timeout.test.tsx` holds the timeout under reduced motion.
 */
describe('toasts in their exit (real browser)', () => {
	function renderToasts(position?: 'top' | 'bottom'): ToastContextValue {
		let api = {} as ToastContextValue

		function Api() {
			const value = useToast()

			useEffect(() => {
				api = value
			}, [value])

			return <button type="button">Page</button>
		}

		renderUI(
			<ToastProvider>
				<Api />
				<Toast position={position} />
			</ToastProvider>,
		)

		return api
	}

	const closeButtons = () => screen.getAllByRole('button', { name: /close|dismiss/i })

	it.each([0, 1])(
		'gives the focus of toast %i back to the page when each toast closes in one task',
		async (index) => {
			const api = renderToasts()

			screen.getByText('Page').focus()

			act(() => {
				api.toast({ id: 'a', title: 'Alpha', duration: Infinity })

				api.toast({ id: 'b', title: 'Beta', duration: Infinity })
			})

			await waitFor(() => expect(closeButtons()).toHaveLength(2))

			act(() => closeButtons()[index]?.focus())

			act(() => {
				api.dismiss('a')

				api.dismiss('b')
			})

			await waitFor(() => expect(screen.queryByRole('listitem')).toBeNull())

			expect(screen.getByText('Page')).toHaveFocus()
		},
	)

	it('moves the focus past a toast in its exit on F8', async () => {
		const api = renderToasts()

		act(() => {
			api.toast({ id: 'a', title: 'Alpha', duration: Infinity })

			api.toast({ id: 'b', title: 'Beta', duration: Infinity })
		})

		await waitFor(() => expect(closeButtons()).toHaveLength(2))

		const item = (title: string) => present(screen.getByText(title).closest('li'), title)

		const leaving = item('Beta')

		act(() => api.dismiss('b'))

		await waitFor(() => expect(leaving).toHaveAttribute('inert'), { interval: 5 })

		fireEvent.keyDown(document.body, { key: 'F8' })

		expect(leaving).toBeInTheDocument()

		expect(item('Alpha')).toContainElement(document.activeElement as HTMLElement)
	})

	it('collapses a toast whose time is up over more than one frame', async () => {
		const api = renderToasts()

		act(() => {
			api.toast({ id: 'a', title: 'Alpha', duration: 50 })
		})

		const item = present(document.querySelector('[data-slot="toast-viewport"] li'), 'the item')

		const full = item.getBoundingClientRect().height

		const samples = await sampleTravel(item, full, 0)

		expect(hasIntermediate(samples, 0, full)).toBe(true)
	})

	// The gap is on the side that faces the next toast, so each edge closes its own side.
	it.each([
		['top', 'paddingBottom'],
		['bottom', 'paddingTop'],
	] as const)('closes the gap of a toast whose time is up at the %s edge', async (edge, side) => {
		const api = renderToasts(edge)

		act(() => {
			api.toast({ id: 'a', title: 'Alpha', duration: 50 })
		})

		const item = present(document.querySelector('[data-slot="toast-viewport"] li'), 'the item')

		const gap = () => Number.parseFloat(getComputedStyle(item)[side])

		const full = gap()

		expect(full).toBeGreaterThan(0)

		// A toast that left the page has no computed padding, so only a gap that closes ends the wait.
		expect(await sampleUntil(gap, (value) => value < full)).toBeLessThan(full)
	})

	it('shows a toast that takes the id of a toast in its exit at its own height', async () => {
		const api = renderToasts()

		act(() => {
			api.toast({ id: 'a', title: 'Alpha', duration: 50 })
		})

		const old = present(document.querySelector('[data-slot="toast-viewport"] li'), 'the old item')

		await waitFor(() => expect(old).toHaveAttribute('inert'), { interval: 5 })

		act(() => {
			api.toast({
				id: 'a',
				title: 'Alpha',
				description: 'More text. '.repeat(40),
				duration: Infinity,
			})
		})

		await waitFor(() => expect(old.isConnected).toBe(false))

		const item = screen.getByRole('listitem')

		const card = present(item.firstElementChild, 'the card')

		expect(item.getBoundingClientRect().height).toBeGreaterThanOrEqual(
			card.getBoundingClientRect().height,
		)
	})
})
