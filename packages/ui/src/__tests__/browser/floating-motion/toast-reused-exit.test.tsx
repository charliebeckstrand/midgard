import { useEffect } from 'react'
import { describe, expect, it } from 'vitest'
import { Toast, ToastProvider, useToast } from '../../../components/toast'
import type { ToastContextValue } from '../../../components/toast/context'
import { act, present, renderUI, screen, waitFor } from '../../helpers'

/**
 * Toasts that leave, with real exits (real Motion). The jsdom Motion mock ends
 * an exit at once, so only this project holds a toast in its exit.
 */
describe('toasts in their exit (real browser)', () => {
	function renderToasts(): ToastContextValue {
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
				<Toast />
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
