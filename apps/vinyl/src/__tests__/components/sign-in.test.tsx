// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { SignIn } from '../../components/sign-in'

const go = { assign: vi.fn(), replace: vi.fn() }

const request = vi.fn<typeof fetch>()

beforeEach(() => {
	vi.clearAllMocks()

	vi.stubGlobal('location', go)

	vi.stubGlobal('fetch', request)
})

const open = (error?: 'failed' | 'expired') =>
	render(
		<UIProvider>
			<SignIn next="/collection/ada?record=r1" error={error} />
		</UIProvider>,
	)

/** Opens the form of the token, and sends `token`. */
function send(token: string) {
	open()

	fireEvent.click(screen.getByRole('button', { name: 'Use a token' }))

	const field = screen.getByLabelText(/Personal access token/)

	expect(field).toHaveFocus()

	fireEvent.change(field, { target: { value: token } })

	fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

it('goes to Discogs, and keeps the page to open after it', () => {
	open()

	fireEvent.click(screen.getByRole('button', { name: 'Continue with Discogs' }))

	expect(go.assign).toHaveBeenCalledExactlyOnceWith(
		`/login/discogs?next=${encodeURIComponent('/collection/ada?record=r1')}`,
	)
})

it('signs in with a token, and opens the page', async () => {
	request.mockResolvedValue(new Response(null, { status: 204 }))

	send(' secret ')

	await waitFor(() =>
		expect(go.replace).toHaveBeenCalledExactlyOnceWith('/collection/ada?record=r1'),
	)

	expect(request.mock.calls[0]?.[1]?.body).toBe('{"token":"secret"}')
})

it('tells that Discogs refused the token, and stays', async () => {
	request.mockResolvedValue(
		Response.json({ message: 'Discogs did not accept this token.' }, { status: 422 }),
	)

	send('wrong')

	expect(await screen.findByText('Discogs did not accept this token.')).toBeInTheDocument()

	expect(go.replace).not.toHaveBeenCalled()
})

it('tells why the last sign-in ended', () => {
	open('expired')

	expect(screen.getByText('Discogs ended your access. Sign in again.')).toBeInTheDocument()
})
