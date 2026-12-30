// @vitest-environment jsdom
import { startAuthentication } from '@simplewebauthn/browser'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmSignIn } from '../auth/confirm-sign-in'
import { expireSession } from '../auth/return-path'

vi.mock('@simplewebauthn/browser', () => ({ startAuthentication: vi.fn() }))

vi.mock('../auth/return-path', () => ({ expireSession: vi.fn() }))

const ok = () => new Response(null, { status: 204 })

/** Renders the form against a gateway that gives `answer` to a proof. */
function renderForm({
	password = true,
	passkey = true,
	answer = ok,
	options = () => Response.json({}),
} = {}) {
	const onVerified = vi.fn()

	const sent: Array<[path: string, body: unknown]> = []

	vi.stubGlobal(
		'fetch',
		vi.fn(async (request: Request) => {
			const path = new URL(request.url).pathname

			sent.push([path, await request.json().catch(() => undefined)])

			return path === '/auth/session/verify/options' ? options() : answer()
		}),
	)

	render(
		<UIProvider>
			<ConfirmSignIn
				email="a@example.com"
				password={password}
				passkey={passkey}
				onVerified={onVerified}
				onCancel={() => {}}
				render={(_, form) => form}
			/>
		</UIProvider>,
	)

	return { onVerified, sent }
}

async function typePassword() {
	fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'my-password' } })

	await act(async () => {
		fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
	})
}

describe('ConfirmSignIn', () => {
	it('confirms with the password', async () => {
		const { onVerified, sent } = renderForm()

		await typePassword()

		expect(onVerified).toHaveBeenCalled()

		expect(sent).toEqual([['/auth/session/confirm', { password: 'my-password' }]])
	})

	it('confirms with a passkey', async () => {
		vi.mocked(startAuthentication).mockResolvedValue({ id: 'key' } as never)

		const { onVerified, sent } = renderForm({ password: false })

		expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Use an existing passkey' }))

		await waitFor(() => expect(onVerified).toHaveBeenCalled())

		expect(sent.at(-1)).toEqual(['/auth/session/confirm', { passkey: { id: 'key' } }])
	})

	it('asks for the passkey one time for a double press of the button', async () => {
		vi.mocked(startAuthentication).mockReturnValue(new Promise(() => {}))

		const { sent } = renderForm()

		const passkey = screen.getByRole('button', { name: 'Use an existing passkey' })

		fireEvent.click(passkey)

		fireEvent.click(passkey)

		await waitFor(() => expect(startAuthentication).toHaveBeenCalled())

		expect(sent).toHaveLength(1)
	})

	it.each([
		[
			'the user cancels the passkey',
			() => Response.json({}),
			'The passkey check did not complete. Try again.',
		],
		[
			'the gateway refuses the check',
			() => Response.json({ message: 'You have no passkeys' }, { status: 409 }),
			'You have no passkeys',
		],
	])('says so when %s', async (_, options, message) => {
		vi.mocked(startAuthentication).mockRejectedValue(new DOMException('no', 'NotAllowedError'))

		const { onVerified } = renderForm({ options })

		fireEvent.click(screen.getByRole('button', { name: 'Use an existing passkey' }))

		expect(await screen.findByText(message)).toBeInTheDocument()

		expect(onVerified).not.toHaveBeenCalled()
	})

	it('shows why the gateway refused the password', async () => {
		const { onVerified } = renderForm({
			answer: () => Response.json({ message: 'That password is not correct' }, { status: 400 }),
		})

		await typePassword()

		expect(screen.getByText('That password is not correct')).toBeInTheDocument()

		const field = screen.getByLabelText('Password')

		expect(field).toBeInvalid()

		expect(field).toHaveAccessibleDescription('That password is not correct')

		expect(field).toHaveFocus()

		expect(screen.queryByRole('alert')).not.toBeInTheDocument()

		expect(onVerified).not.toHaveBeenCalled()
	})

	it('shows an error that is not about the password in an alert, until a refused password', async () => {
		const answers = [
			Response.json({ message: 'The server is busy' }, { status: 503 }),
			Response.json({ message: 'That password is not correct' }, { status: 400 }),
		]

		renderForm({ answer: () => answers.shift() ?? ok() })

		await typePassword()

		expect(screen.getByRole('alert')).toHaveTextContent('The server is busy')

		expect(screen.getByLabelText('Password')).toBeValid()

		await typePassword()

		expect(screen.getByText('That password is not correct')).toBeInTheDocument()

		expect(screen.queryByRole('alert')).not.toBeInTheDocument()
	})

	it('shows a refused passkey in an alert, not on the password', async () => {
		vi.mocked(startAuthentication).mockResolvedValue({ id: 'key' } as never)

		renderForm({
			answer: () => Response.json({ message: 'That passkey was not accepted' }, { status: 400 }),
		})

		fireEvent.click(screen.getByRole('button', { name: 'Use an existing passkey' }))

		expect(await screen.findByRole('alert')).toHaveTextContent('That passkey was not accepted')

		expect(screen.getByLabelText('Password')).not.toHaveAttribute('aria-invalid')
	})

	it('goes to the sign-in page when the gateway ended the session', async () => {
		renderForm({ answer: () => Response.json({ code: 'sign_in_expired' }, { status: 410 }) })

		await typePassword()

		expect(expireSession).toHaveBeenCalled()
	})

	it('emails a link that sets a password to a user with no password and no passkey', async () => {
		const { sent } = renderForm({ password: false, passkey: false })

		fireEvent.click(screen.getByRole('button', { name: 'Send link' }))

		expect(await screen.findByRole('button', { name: 'Send another link' })).toBeInTheDocument()

		expect(sent).toEqual([['/auth/reset-password', { email: 'a@example.com' }]])
	})

	it('sends one link for a double press of the button, and another one after it', async () => {
		const { sent } = renderForm({ password: false, passkey: false })

		const send = screen.getByRole('button', { name: 'Send link' })

		fireEvent.click(send)

		fireEvent.click(send)

		await screen.findByRole('button', { name: 'Send another link' })

		expect(sent).toHaveLength(1)

		await waitFor(() => expect(send).not.toHaveAttribute('aria-busy', 'true'))

		fireEvent.click(send)

		await waitFor(() => expect(sent).toHaveLength(2))
	})
})
