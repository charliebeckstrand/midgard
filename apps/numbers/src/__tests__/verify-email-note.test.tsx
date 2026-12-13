// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { VerifyEmailNote } from '../components/verify-email-note'

/** Renders the note with its line. */
function renderNote() {
	return render(
		<UIProvider>
			<VerifyEmailNote>Verify your email to keep the stats of your runs.</VerifyEmailNote>
		</UIProvider>,
	)
}

afterEach(() => {
	cleanup()

	vi.unstubAllGlobals()
})

describe('VerifyEmailNote', () => {
	it('sends one link for two presses, and shows that it sent it', async () => {
		// The gateway sends one link each minute, and refuses another with a `429`.
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(new Response(null, { status: 204 }))
			.mockResolvedValue(Response.json({ message: 'Too many requests' }, { status: 429 }))

		vi.stubGlobal('fetch', fetch)

		renderNote()

		const button = screen.getByRole('button', { name: 'Send link' })

		// Two presses, as in a double click: React renders after each one.
		act(() => {
			fireEvent.click(button)
		})

		act(() => {
			fireEvent.click(button)
		})

		await vi.waitFor(() => expect(button.textContent).toBe('Link sent, check your email'))

		expect(button).toBeDisabled()

		expect(fetch).toHaveBeenCalledOnce()
	})

	it('shows that the link did not send, and sends again on the next press', async () => {
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(Response.json({ message: 'Server error' }, { status: 500 }))
			.mockResolvedValue(new Response(null, { status: 204 }))

		vi.stubGlobal('fetch', fetch)

		renderNote()

		const button = screen.getByRole('button', { name: 'Send link' })

		fireEvent.click(button)

		await vi.waitFor(() => expect(button.textContent).toBe('Link not sent, try again later'))

		fireEvent.click(button)

		await vi.waitFor(() => expect(button.textContent).toBe('Link sent, check your email'))

		expect(fetch).toHaveBeenCalledTimes(2)
	})
})
