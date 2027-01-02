// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import LoginLayout from '../../../app/login/layout'
import { SignIn, TokenSignIn } from '../../components/sign-in'
import type { SignInError } from '../../utilities/return-target'

const router = vi.hoisted(() => ({ bfcacheId: 'first' }))

vi.mock('next/navigation', () => ({ useRouter: () => router }))

const go = { assign: vi.fn(), replace: vi.fn() }

const request = vi.fn<typeof fetch>()

beforeEach(() => {
	vi.clearAllMocks()

	router.bfcacheId = 'first'

	vi.stubGlobal('location', go)

	vi.stubGlobal('fetch', request)
})

const NEXT = '/collection/ada?record=r1'

const open = (error?: SignInError) =>
	render(
		<UIProvider>
			<SignIn next={NEXT} error={error} />
		</UIProvider>,
	)

const tokenPage = () => (
	<UIProvider>
		<TokenSignIn next={NEXT} />
	</UIProvider>
)

const openToken = () => render(tokenPage())

/** Opens the form of the token, and sends `token`. */
function send(token: string) {
	openToken()

	const field = screen.getByLabelText(/Personal access token/)

	expect(field).toHaveFocus()

	fireEvent.change(field, { target: { value: token } })

	fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

it('goes to Discogs, and keeps the page to open after it', () => {
	open()

	fireEvent.click(screen.getByRole('button', { name: 'Continue with Discogs' }))

	expect(go.assign).toHaveBeenCalledExactlyOnceWith(
		`/login/discogs?next=${encodeURIComponent(NEXT)}`,
	)
})

it('links to the page of the token and back, and keeps the page to open', () => {
	const { unmount } = open()

	expect(screen.queryByLabelText(/Personal access token/)).not.toBeInTheDocument()

	expect(screen.getByRole('link', { name: 'Use a token' })).toHaveAttribute(
		'href',
		`/login/token?next=${encodeURIComponent(NEXT)}`,
	)

	unmount()

	openToken()

	expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute(
		'href',
		`/login?next=${encodeURIComponent(NEXT)}`,
	)
})

it('signs in with a token, and opens the page', async () => {
	request.mockResolvedValue(new Response(null, { status: 204 }))

	send(' secret ')

	await waitFor(() => expect(go.replace).toHaveBeenCalledExactlyOnceWith(NEXT))

	expect(request.mock.calls[0]?.[1]?.body).toBe('{"token":"secret"}')
})

it('keeps the loading state until the page opens', async () => {
	request.mockResolvedValue(new Response(null, { status: 204 }))

	send('secret')

	await waitFor(() => expect(go.replace).toHaveBeenCalled())

	// A submit that ended would clear the loading state here.
	await act(async () => {})

	expect(screen.getByRole('button', { name: /Sign in/ })).toHaveAttribute('aria-disabled', 'true')
})

it('tells that Discogs refused the token, and stays', async () => {
	request.mockResolvedValue(
		Response.json({ message: 'Discogs did not accept this token.' }, { status: 422 }),
	)

	send('wrong')

	expect(await screen.findByText('Discogs did not accept this token.')).toBeInTheDocument()

	expect(go.replace).not.toHaveBeenCalled()
})

it('gives a new form at the next visit', async () => {
	const { rerender } = openToken()

	fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

	expect((await screen.findAllByText('Fill in this field.')).length).toBeGreaterThan(0)

	router.bfcacheId = 'second'

	rerender(tokenPage())

	expect(screen.queryByText('Fill in this field.')).not.toBeInTheDocument()

	expect(screen.getByLabelText(/Personal access token/)).toHaveFocus()
})

it('tells why the last sign-in ended', () => {
	open('expired')

	expect(screen.getByRole('alert')).toHaveTextContent('Discogs ended your access. Sign in again.')
})

it('names the app in the heading', () => {
	render(<LoginLayout>{null}</LoginLayout>)

	expect(screen.getByRole('heading', { name: 'Sign in to Vinyl' })).toBeInTheDocument()
})

it('tells a guest why the link of a collection opens the sign-in', () => {
	open('hidden')

	const reason = screen.getByText('This collection is private or does not exist.')

	// It is no failure, so a screen reader does not interrupt for it.
	expect(reason.closest('[role="status"]')).toBeInTheDocument()
})
