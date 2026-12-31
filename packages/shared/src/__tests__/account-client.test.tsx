// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { startTransition } from 'react'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import type { Identity, Passkey } from '../account/account-api'
import { AccountClient } from '../account/account-client'
import { accountKeys } from '../account/account-queries'
import type { AccountTab } from '../account/account-tab'
import { accountTabPath } from '../account/account-tab'

const refresh = vi.hoisted(() => vi.fn())

vi.mock('next/navigation', async () => ({
	...(await import('./helpers/address')),
	useRouter: () => ({ refresh }),
}))

const user = { id: '1', email: 'a@example.com', is_verified: true, roles: ['admin'] } as User

const factors = { enabled: true, email: true, passkeys: 1, recovery_codes: 8 }

type Options = {
	passkeys?: Passkey[]
	identities?: Identity[]
	name?: string | null
	hasPassword?: boolean
	tab?: AccountTab
	totp?: boolean
	roles?: User['roles']
	verified?: boolean
}

/** Renders the account page, of an admin and on the security tab by default. */
function renderAccount({
	passkeys = [],
	identities = [],
	name = null,
	hasPassword = true,
	tab = 'security',
	totp = true,
	roles = user.roles,
	verified = true,
}: Options = {}) {
	// The seeds stay fresh, so no query calls the gateway.
	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } },
	})

	const readAt = Date.now()

	window.history.replaceState(null, '', accountTabPath(tab))

	const page = (hasPassword: boolean, is_verified = verified) => (
		<QueryClientProvider client={client}>
			<UIProvider>
				<AccountClient
					user={{ ...user, name, roles, is_verified }}
					hasPassword={hasPassword}
					passwordChangedAt={null}
					passkeys={{ data: passkeys, readAt }}
					factors={{ data: { ...factors, totp }, readAt }}
					identities={{ data: identities, readAt }}
					activity={[]}
					providers={[]}
				/>
			</UIProvider>
		</QueryClientProvider>
	)

	const { rerender } = render(page(hasPassword))

	return {
		client,
		/** Renders the page as a refresh does after the password came or went. */
		refreshWith: (hasPassword: boolean) => rerender(page(hasPassword)),
		/** Renders the page as a refresh does after the user verified the email. */
		verify: () => rerender(page(hasPassword, true)),
	}
}

describe('AccountClient', () => {
	it.each([
		['Ann', 'Ann'],
		[null, 'No name'],
	])('shows the name %s and the email on lines of their own', (name, text) => {
		renderAccount({ name, tab: 'profile' })

		expect(screen.getByText(text)).toBeInTheDocument()

		expect(screen.getByText('a@example.com')).toBeInTheDocument()
	})

	it('keeps the address on the open tab', () => {
		renderAccount({ tab: 'profile' })

		fireEvent.click(screen.getByRole('tab', { name: 'Security' }))

		expect(window.location.href).toMatch(/\/account\?tab=security$/)

		fireEvent.click(screen.getByRole('tab', { name: 'Profile' }))

		expect(window.location.href).toMatch(/\/account$/)
	})

	it('keeps the setup of an authenticator app through a switch of the tabs', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ secret: 'ABCD', uri: 'otpauth://totp/a?secret=ABCD' })),
		)

		renderAccount({ totp: false })

		fireEvent.click(screen.getByRole('button', { name: 'Add an authenticator app' }))

		expect(await screen.findByText('ABCD')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('tab', { name: 'Profile' }))

		fireEvent.click(screen.getByRole('tab', { name: 'Security' }))

		expect(screen.getByText('ABCD')).toBeVisible()
	})

	it('opens the tab of the address when the address changes', () => {
		renderAccount()

		act(() => window.history.replaceState(null, '', '/account'))

		expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Profile')
	})

	it('keeps the passkeys when a removal lands while the profile tab shows', async ({ signal }) => {
		const { client, passkeys, respond } = await startPasskeyRemoval(2)

		// Switch from the dialog frames to the zero-delay timer that drops a
		// seeded query with no reader.
		signal.throwIfAborted()
		vi.useRealTimers()
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

		fireEvent.click(screen.getByRole('tab', { name: 'Profile' }))

		await act(async () => {
			await vi.advanceTimersByTimeAsync(0)
		})

		signal.throwIfAborted()
		vi.useRealTimers()

		expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Profile')

		expect(client.getQueryData(accountKeys.passkeys)).toEqual(passkeys)

		await act(async () => respond())

		await waitFor(() => expect(client.getQueryData(accountKeys.passkeys)).toEqual([passkeys[1]]))

		fireEvent.click(screen.getByRole('tab', { name: 'Security' }))

		const list = within(screen.getByRole('list', { name: 'Passkeys' }))

		expect(list.getAllByRole('listitem')).toHaveLength(1)

		expect(list.getByRole('button', { name: 'Remove Two' })).toBeVisible()
	})

	it.each([
		['Sign out', 'Sign out'],
		['Remove Passkey 1', 'Remove'],
		['Remove the authenticator app', 'Remove'],
	])('shows why the gateway refused, after %s', async (name, confirmName) => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ message: 'Sign in again.' }, { status: 403 })),
		)

		renderAccount({ passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[] })

		fireEvent.click(screen.getByRole('button', { name }))

		const confirm = await screen.findByRole('alertdialog')

		fireEvent.click(within(confirm).getByRole('button', { name: confirmName }))

		expect(await screen.findByText('Sign in again.')).toBeInTheDocument()
	})

	it.each([
		['Download', 'Download your data'],
		['Delete', 'Delete your account'],
	])('shows a refusal of "%s" under the heading "%s"', async (name, heading) => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ message: 'Not now.' }, { status: 400 })),
		)

		renderAccount({ tab: 'profile', roles: [] })

		fireEvent.click(screen.getByRole('button', { name }))

		if (name === 'Delete') {
			const dialog = await screen.findByRole('alertdialog')

			fireEvent.click(within(dialog).getByRole('button', { name }))
		}

		const error = await screen.findByText('Not now.')

		const above = screen
			.getAllByRole('heading', { hidden: true })
			.filter((each) => each.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING)

		expect(above.at(-1)).toHaveTextContent(heading)
	})

	it('confirms a sign-out everywhere else in the neutral color, and a removal in red', async () => {
		renderWithDialogFrames()

		/** Opens a confirmation, and gives the classes of its confirm button. */
		const confirmClass = async (button: string, confirm: string) => {
			fireEvent.click(screen.getByRole('button', { name: button }))

			const confirmation = await screen.findByRole('alertdialog')

			const dialog = within(confirmation)

			const { className } = dialog.getByRole('button', { name: confirm })

			fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))

			await waitForClose(confirmation, 'alertdialog')

			return className
		}

		const neutral = await confirmClass('Create new codes', 'Create new codes')

		expect(await confirmClass('Sign out', 'Sign out')).toBe(neutral)

		expect(await confirmClass('Remove the authenticator app', 'Remove')).not.toBe(neutral)
	})

	it('shows a refusal of a passkey after the list, near "Add"', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ message: 'Not now.' }, { status: 400 })),
		)

		renderAccount({ passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[] })

		fireEvent.click(screen.getByRole('button', { name: 'Add a passkey' }))

		const error = await screen.findByText('Not now.')

		expect(screen.getByRole('list', { name: 'Passkeys' }).compareDocumentPosition(error)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		)
	})

	it('removes a connected account from the card after its disconnect', async () => {
		const sent = stubGateway({
			'DELETE /auth/oauth/identities/github': () => new Response(null, { status: 204 }),
			'GET /auth/mfa': () => Response.json({ ...factors, totp: true }),
			'GET /auth/passkeys': () => Response.json({ data: [] }),
			'GET /auth/oauth/identities': () => Response.json({ identities: [] }),
		})

		renderAccount({
			identities: [{ provider: 'github', email: null, created_at: '2026-01-01T00:00:00Z' }],
		})

		fireEvent.click(screen.getByRole('button', { name: 'Disconnect GitHub' }))

		const confirm = await screen.findByRole('alertdialog')

		fireEvent.click(within(confirm).getByRole('button', { name: 'Disconnect' }))

		// The app connects no account, so the card goes away with the last one.
		await waitFor(() => expect(screen.queryByText('Connected accounts')).not.toBeInTheDocument())

		expect(sent).toEqual([{ route: 'DELETE /auth/oauth/identities/github', body: undefined }])
	})

	it('ends the other sessions only after the confirmation', async () => {
		const sent = stubGateway({
			'DELETE /auth/sessions': () => new Response(null, { status: 204 }),
			'GET /auth/mfa': () => Response.json({ ...factors, totp: true }),
			'GET /auth/passkeys': () => Response.json({ data: [] }),
			'GET /auth/oauth/identities': () => Response.json({ identities: [] }),
		})

		renderAccount()

		fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

		const confirm = await screen.findByRole('alertdialog')

		expect(sent).toEqual([])

		fireEvent.click(within(confirm).getByRole('button', { name: 'Sign out' }))

		expect(await screen.findByText('You are signed out everywhere else.')).toBeInTheDocument()

		expect(sent).toEqual([{ route: 'DELETE /auth/sessions', body: undefined }])
	})

	it('puts the add button after the passkeys, with no description', () => {
		renderAccount({ passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[] })

		const list = screen.getByRole('list', { name: 'Passkeys' })

		const add = screen.getByRole('button', { name: 'Add a passkey' })

		expect(list.compareDocumentPosition(add)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

		expect(screen.queryByText(/signs you in with your device/)).not.toBeInTheDocument()
	})

	it('shows when a passkey was added in the format of the page, with no format from the app', () => {
		renderAccount({
			passkeys: [{ id: '1', created_at: new Date(2026, 9, 6, 12, 40).toISOString() }] as Passkey[],
		})

		expect(screen.getByRole('list', { name: 'Passkeys' })).toHaveTextContent(
			'Added Oct 6, 2026Not used yet',
		)
	})

	it('explains a passkey while the user has none', () => {
		renderAccount()

		expect(screen.getByText(/signs you in with your device/)).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Add a passkey' })).toBeInTheDocument()
	})

	/** Answers each request by its method and path, and keeps what each write sent. */
	function stubGateway(answers: Record<string, () => Response | Promise<Response>>) {
		const sent: Array<{ route: string; body: unknown }> = []

		vi.stubGlobal(
			'fetch',
			vi.fn(async (request: Request) => {
				const route = `${request.method} ${new URL(request.url).pathname}`

				if (request.method !== 'GET') {
					sent.push({ route, body: await request.json().catch(() => undefined) })
				}

				return answers[route]?.() ?? new Response(null, { status: 404 })
			}),
		)

		return sent
	}

	const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

	/** Finds the controls of the dialog that the button opened. */
	async function openForm(action: string) {
		press(action)

		const dialog = await screen.findByRole('dialog')

		expect(dialog).toHaveAccessibleName(action)

		const form = within(dialog)

		return {
			dialog,
			type: (label: string, value: string) =>
				fireEvent.change(form.getByLabelText(label), { target: { value } }),
			press: (name: string) => fireEvent.click(form.getByRole('button', { name })),
		}
	}

	/** Drives panel animations in waitForClose. Gateway and query timers stay real. */
	function renderWithDialogFrames(options?: Options) {
		vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })

		return renderAccount(options)
	}

	/** Waits for the panel to leave before the next press on the page. */
	async function waitForClose(panel: HTMLElement, role: 'dialog' | 'alertdialog') {
		await waitFor(async () => {
			await act(async () => {
				vi.runAllTimers()
			})

			expect(panel.isConnected).toBe(false)
		})

		expect(screen.queryByRole(role)).not.toBeInTheDocument()
	}

	async function editDetails(values: { name?: string; email?: string }) {
		renderWithDialogFrames({ name: 'Ann', tab: 'profile' })

		const details = await openForm('Edit your details')

		if (values.name !== undefined) details.type('Name', values.name)

		if (values.email !== undefined) details.type('Email', values.email)

		details.press('Save')

		return details
	}

	async function addPassword() {
		const form = await openForm('Add a password')

		form.type('New password', 'a-new-password')

		form.type('Confirm password', 'a-new-password')

		form.press('Save')

		return form.dialog
	}

	it.each([
		[' Ann Lee ', 'Ann Lee'],
		['', null],
	])('saves the name "%s" as %s, and leaves the email', async (typed, name) => {
		const sent = stubGateway({ 'PATCH /auth/account': () => Response.json({}) })

		const details = await editDetails({ name: typed })

		await waitForClose(details.dialog, 'dialog')

		expect(sent).toEqual([{ route: 'PATCH /auth/account', body: { name } }])

		expect(refresh).toHaveBeenCalledOnce()
	})

	it('closes with no request when nothing changed', async () => {
		const sent = stubGateway({})

		const details = await editDetails({})

		await waitForClose(details.dialog, 'dialog')

		expect(sent).toEqual([])
	})

	const CODE = 'Verification code'

	it('changes the email with the code from the new inbox', async () => {
		const sent = stubGateway({
			'POST /auth/account/email': () => new Response(null, { status: 204 }),
			'POST /auth/account/email/confirm': () => Response.json({}),
		})

		const details = await editDetails({ email: 'new@example.com' })

		expect(await screen.findByRole('dialog', { name: 'Check your email' })).toHaveTextContent(
			'Enter the 6-digit code we sent to new@example.com.',
		)

		// A whole code in one edit, as a paste or an autofill, needs no press of the button.
		details.type(CODE, '123 456')

		await waitForClose(details.dialog, 'dialog')

		expect(sent).toEqual([
			{ route: 'POST /auth/account/email', body: { email: 'new@example.com' } },
			{ route: 'POST /auth/account/email/confirm', body: { code: '123456' } },
		])

		expect(refresh).toHaveBeenCalledOnce()
	})

	it('edits the details with a button that takes no room, so the title does not move down', () => {
		renderAccount({ name: 'Ann', tab: 'profile' })

		expect(screen.getByRole('button', { name: 'Edit your details' })).toHaveAttribute(
			'data-variant',
			'flush',
		)
	})

	it('shows a refused code, and goes back to the email that the user typed', async () => {
		stubGateway({
			'POST /auth/account/email': () => new Response(null, { status: 204 }),
			'POST /auth/account/email/confirm': () =>
				Response.json({ message: 'That code is not correct.' }, { status: 400 }),
		})

		const details = await editDetails({ email: 'new@example.com' })

		await within(details.dialog).findByLabelText(CODE)

		details.type(CODE, '000000')

		details.press('Change email')

		expect(await screen.findByText('That code is not correct.')).toBeInTheDocument()

		expect(screen.getByLabelText(CODE)).toHaveAccessibleDescription('That code is not correct.')

		details.press('Back')

		expect(screen.getByLabelText('Email')).toHaveValue('new@example.com')
	})

	it.each([
		['email_recently_sent', 0],
		['too_many_emails', 1],
	])(
		'asks for the code again in a dialog that closed, when the gateway answers %s',
		async (code, notices) => {
			const answers = [new Response(null, { status: 204 })]

			stubGateway({
				'POST /auth/account/email': () =>
					answers.shift() ?? Response.json({ code, message: 'Not now.' }, { status: 429 }),
			})

			const first = await editDetails({ email: 'new@example.com' })

			await within(first.dialog).findByLabelText(CODE)

			fireEvent.keyDown(first.dialog, { key: 'Escape' })

			await waitForClose(first.dialog, 'dialog')

			const details = await openForm('Edit your details')

			details.type('Email', 'new@example.com')

			details.press('Save')

			expect(await within(details.dialog).findByLabelText(CODE)).toBeInTheDocument()

			// After the daily limit, the last code can be too old, so the step says why no new one came.
			expect(screen.queryAllByText('Not now.')).toHaveLength(notices)

			details.press('Back')

			// No code went to this email, so the dialog shows why.
			details.type('Email', 'other@example.com')

			details.press('Save')

			expect(await screen.findByText('Not now.')).toBeInTheDocument()
		},
	)

	it.each([
		[true, 'Change your password', { password: 'a-new-password', current_password: 'the-old-one' }],
		[false, 'Add a password', { password: 'a-new-password' }],
	])('with a password: %s, the card offers "%s"', async (hasPassword, action, body) => {
		const sent = stubGateway({
			'PUT /auth/account/password': () => new Response(null, { status: 204 }),
		})

		renderAccount({ hasPassword })

		expect(screen.queryAllByText('No passwords added.')).toHaveLength(hasPassword ? 0 : 1)

		expect(
			screen.queryAllByRole('list', { name: 'Password' }).map((list) => list.textContent),
		).toEqual(hasPassword ? ['Your password'] : [])

		const form = await openForm(action)

		expect(form.dialog).toHaveAccessibleDescription('A new password signs you out everywhere else.')

		if (hasPassword) form.type('Current password', 'the-old-one')

		form.type('New password', 'a-new-password')

		form.type('Confirm password', 'a-new-password')

		form.press('Save')

		expect(await screen.findByText(/Your new password is saved/)).toBeInTheDocument()

		expect(sent).toEqual([{ route: 'PUT /auth/account/password', body }])

		expect(refresh).toHaveBeenCalledOnce()
	})

	it.each([
		['password_rejected', 400, 'Current password'],
		['password_breached', 400, 'New password'],
		['email_unverified', 403, null],
	])('shows the refusal %s of a new password on its field', async (code, status, label) => {
		stubGateway({
			'PUT /auth/account/password': () => Response.json({ message: 'Refused.', code }, { status }),
		})

		renderAccount({ hasPassword: true })

		const form = await openForm('Change your password')

		const labels = ['Current password', 'New password', 'Confirm password']

		for (const each of labels) form.type(each, 'a-new-password')

		form.press('Save')

		await screen.findByText('Refused.')

		for (const each of labels) {
			const field = screen.getByLabelText(each)

			if (each === label) expect(field).toHaveAccessibleDescription('Refused.')
			else expect(field).toBeValid()
		}
	})

	it('shows on the email field that the new email is the email of the account', async () => {
		stubGateway({
			'POST /auth/account/email': () =>
				Response.json(
					{ message: 'That is already your email', code: 'email_unchanged' },
					{ status: 409 },
				),
		})

		await editDetails({ email: 'SAME@example.com' })

		await screen.findByText('That is already your email')

		expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('That is already your email')
	})

	it.each([
		['Edit your details', 'profile'],
		['Change your password', 'security'],
		['Rename Passkey 1', 'security'],
		['Remove Passkey 1', 'security'],
		['Remove the authenticator app', 'security'],
	] as const)('shows an icon and no text in the button "%s"', (name, tab) => {
		renderAccount({
			passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[],
			tab,
		})

		const button = screen.getByRole('button', { name })

		expect(button).toHaveTextContent(/^$/)

		expect(button.querySelector('svg')).toBeInTheDocument()
	})

	it.each([
		[204, 'Your password is removed. You are signed out everywhere else.', 1],
		[409, 'Add a passkey first', 0],
	])(
		'removes the password after the user confirms, for the answer %i',
		async (status, notice, refreshes) => {
			const sent = stubGateway({
				'DELETE /auth/account/password': () =>
					status === 204
						? new Response(null, { status })
						: Response.json({ message: 'Add a passkey first', code: 'passkey_needed' }, { status }),
			})

			renderAccount({ passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[] })

			press('Remove your password')

			const dialog = await screen.findByRole('alertdialog')

			expect(sent).toEqual([])

			fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))

			expect(await screen.findByText(notice)).toBeInTheDocument()

			expect(refresh).toHaveBeenCalledTimes(refreshes)
		},
	)

	it('takes no second submit while the saved password waits for the refresh', async () => {
		const sent = stubGateway({
			'PUT /auth/account/password': () => new Response(null, { status: 204 }),
		})

		let commit = () => {}

		// A refresh in a transition holds back the close, as the refresh of Next does.
		refresh.mockImplementationOnce(() =>
			startTransition(async () => {
				await new Promise<void>((resolve) => {
					commit = resolve
				})
			}),
		)

		renderWithDialogFrames({ hasPassword: false })

		const panel = await addPassword()

		await screen.findByText(/Your new password is saved/)

		expect(screen.getByRole('dialog')).toBe(panel)

		const save = within(panel).getByRole('button', { name: /Save/ })

		// A disabled button would drop the focus out of the dialog.
		expect(save).toBeEnabled()

		fireEvent.click(save)

		await act(async () => commit())

		await waitForClose(panel, 'dialog')

		expect(sent).toHaveLength(1)
	})

	/** Holds the reply to the removal of the first passkey until the test releases it. */
	async function startPasskeyRemoval(count: number) {
		let respond!: () => void

		const response = new Promise<Response>((resolve) => {
			respond = () => resolve(Response.json({ rp_id: 'example.com' }))
		})

		const remove = vi.fn(() => response)

		// Let the next read fail so that it cannot hide a lost cache entry.
		stubGateway({ 'DELETE /auth/passkeys/1': remove })

		const passkeys = [
			{ id: '1', name: 'One', created_at: '2026-01-01T00:00:00Z', last_used_at: null },
			{ id: '2', name: 'Two', created_at: '2026-02-01T00:00:00Z', last_used_at: null },
		].slice(0, count)

		const { client } = renderWithDialogFrames({ passkeys })

		screen.getByRole('button', { name: 'Remove One' }).focus()

		press('Remove One')

		const confirmation = await screen.findByRole('alertdialog')

		fireEvent.click(within(confirmation).getByRole('button', { name: 'Remove' }))

		await waitFor(() => expect(remove).toHaveBeenCalledOnce())

		await waitForClose(confirmation, 'alertdialog')

		return { client, passkeys, respond }
	}

	it.each([1, 2])('keeps the focus after the removal of one of %i passkeys', async (count) => {
		const { respond } = await startPasskeyRemoval(count)

		// One removal at a time, so that an error of the first one still shows.
		if (count === 2) {
			press('Remove Two')

			expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
		}

		await act(async () => respond())

		await waitFor(() =>
			expect(screen.queryByRole('button', { name: 'Remove One' })).not.toBeInTheDocument(),
		)

		expect(
			screen.getByRole('button', { name: count === 1 ? 'Add a passkey' : 'Remove Two' }),
		).toHaveFocus()
	})

	it('drops the error of a verification link when the email is verified', async () => {
		stubGateway({
			'POST /auth/verify-email': () =>
				Response.json(
					{ message: 'Your email is already verified', code: 'email_verified' },
					{ status: 409 },
				),
		})

		const { verify } = renderAccount({ verified: false })

		press('Send a new link')

		expect(await screen.findByText('Your email is already verified')).toBeInTheDocument()

		// The email was verified in another tab, so the page reads its new state.
		expect(refresh).toHaveBeenCalledOnce()

		verify()

		expect(screen.queryByText('Your email is already verified')).not.toBeInTheDocument()
	})

	it('reads the page again when the account got a password in another tab', async () => {
		stubGateway({
			'PUT /auth/account/password': () =>
				Response.json(
					{ message: 'Your account already has a password.', code: 'password_exists' },
					{ status: 409 },
				),
		})

		const { refreshWith } = renderAccount({ hasPassword: false })

		await addPassword()

		expect(await screen.findByText('Your account already has a password.')).toBeInTheDocument()

		expect(refresh).toHaveBeenCalledOnce()

		refreshWith(true)

		expect(screen.getByLabelText('Current password')).toBeInTheDocument()

		expect(screen.getByLabelText('New password')).toHaveValue('a-new-password')
	})

	it('shows only the last result, and focuses "Add", after a new password and its removal', async () => {
		stubGateway({
			'PUT /auth/account/password': () => new Response(null, { status: 204 }),
			'DELETE /auth/account/password': () => new Response(null, { status: 204 }),
		})

		const { refreshWith } = renderWithDialogFrames({
			hasPassword: false,
			passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[],
		})

		const add = async () => {
			const panel = await addPassword()

			await screen.findByText(/Your new password is saved/)

			return panel
		}

		const panel = await add()

		refreshWith(true)

		await waitForClose(panel, 'dialog')

		press('Remove your password')

		const confirmation = await screen.findByRole('alertdialog')

		fireEvent.click(within(confirmation).getByRole('button', { name: 'Remove' }))

		expect(await screen.findByText(/Your password is removed/)).toBeInTheDocument()

		expect(screen.queryByText(/Your new password is saved/)).not.toBeInTheDocument()

		await waitForClose(confirmation, 'alertdialog')

		refreshWith(false)

		expect(screen.getByRole('button', { name: 'Add a password' })).toHaveFocus()

		await add()

		expect(screen.queryByText(/Your password is removed/)).not.toBeInTheDocument()
	})

	it('focuses "Add" when the page has no password before the removal ends', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise(() => {})),
		)

		const { refreshWith } = renderWithDialogFrames({
			passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[],
		})

		press('Remove your password')

		const confirmation = await screen.findByRole('alertdialog')

		fireEvent.click(within(confirmation).getByRole('button', { name: 'Remove' }))

		await waitForClose(confirmation, 'alertdialog')

		refreshWith(false)

		expect(screen.getByRole('button', { name: 'Add a password' })).toHaveFocus()
	})

	it('gives the card of the other devices one title, with a description', () => {
		renderAccount()

		expect(screen.getByRole('heading', { name: 'Other devices' })).toBeInTheDocument()

		expect(
			screen.getByText('Sign out on your other devices and in the other apps.'),
		).toBeInTheDocument()

		expect(
			screen.queryByRole('heading', { name: 'Sign out everywhere else' }),
		).not.toBeInTheDocument()
	})

	it('puts the icons at the end of a row at the edge of the content', () => {
		renderAccount({ passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[] })

		for (const name of ['Change your password', 'Remove your password', 'Rename Passkey 1']) {
			expect(screen.getByRole('button', { name })).toHaveAttribute('data-variant', 'flush')
		}
	})

	it('offers no removal of the password without a passkey', () => {
		renderAccount()

		expect(screen.queryByRole('button', { name: 'Remove your password' })).not.toBeInTheDocument()
	})

	it('renames a passkey in the list', async () => {
		const passkey = {
			id: '1',
			name: null,
			created_at: '2026-01-01T00:00:00Z',
			last_used_at: '2026-02-01T12:00:00Z',
		}

		const sent = stubGateway({
			'PATCH /auth/passkeys/1': () => Response.json({ ...passkey, name: 'My phone' }),
		})

		renderAccount({ passkeys: [passkey] })

		expect(screen.getByText(/Last used/)).toHaveTextContent('Last used Feb 1, 2026')

		press('Rename Passkey 1')

		const form = within(await screen.findByRole('dialog'))

		fireEvent.change(form.getByLabelText('Name'), { target: { value: ' My phone ' } })

		fireEvent.click(form.getByRole('button', { name: 'Save' }))

		expect(await screen.findByText('My phone')).toBeInTheDocument()

		expect(sent).toEqual([{ route: 'PATCH /auth/passkeys/1', body: { name: 'My phone' } }])
	})
})
