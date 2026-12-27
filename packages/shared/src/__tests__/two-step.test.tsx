// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Activity } from 'react'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import type { Factors } from '../account/account-api'
import {
	confirmTotp,
	generateRecoveryCodes,
	removeTotp,
	setEmailCodes,
	startTotpSetup,
} from '../account/account-api'
import { TwoStep } from '../account/two-step'
import { RequestError } from '../auth'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

vi.mock('../account/account-api', () => ({
	confirmTotp: vi.fn(async () => undefined),
	generateRecoveryCodes: vi.fn(),
	removeTotp: vi.fn(),
	setEmailCodes: vi.fn(async () => undefined),
	startTotpSetup: vi.fn(async () => ({ secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/test' })),
}))

/** The factors of a user with the given count of recovery codes. */
function factors(overrides: Partial<Factors>): Factors {
	return { enabled: false, email: false, passkeys: 0, totp: false, recovery_codes: 0, ...overrides }
}

/** Renders the card with the providers of the signed-in pages. */
function renderTwoStep(value: Factors, admin = false) {
	const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })

	const card = (value: Factors, mode: 'visible' | 'hidden' = 'visible') => (
		<QueryClientProvider client={client}>
			<UIProvider>
				<Activity mode={mode}>
					<TwoStep factors={value} admin={admin}>
						{null}
					</TwoStep>
				</Activity>
			</UIProvider>
		</QueryClientProvider>
	)

	const { rerender } = render(card(value))

	return {
		update: (next: Factors) => rerender(card(next)),
		/** Hides the page and shows it again, as Next does when the user leaves it and comes back. */
		leaveAndReturn: () => {
			rerender(card(value, 'hidden'))

			rerender(card(value))
		},
	}
}

describe('TwoStep', () => {
	it('names the card', () => {
		renderTwoStep(factors({}))

		expect(screen.getByRole('heading', { name: 'Two-factor authentication' })).toBeInTheDocument()
	})

	it('turns on the emailed codes of a user', async () => {
		renderTwoStep(factors({}))

		fireEvent.click(screen.getByRole('button', { name: 'Enable email codes' }))

		await vi.waitFor(() => expect(vi.mocked(setEmailCodes).mock.calls[0]?.[0]).toBe(true))
	})

	it('turns off the emailed codes only after the user confirms', async () => {
		renderTwoStep(factors({ enabled: true, email: true }))

		fireEvent.click(screen.getByRole('button', { name: 'Disable email codes' }))

		const dialog = await screen.findByRole('alertdialog')

		expect(setEmailCodes).not.toHaveBeenCalled()

		fireEvent.click(within(dialog).getByRole('button', { name: 'Disable' }))

		await vi.waitFor(() => expect(vi.mocked(setEmailCodes).mock.calls[0]?.[0]).toBe(false))
	})

	it('gives an admin no switch for the emailed codes', () => {
		renderTwoStep(factors({ enabled: true, email: true }), true)

		expect(screen.queryByText('Email codes')).not.toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Disable email codes' })).not.toBeInTheDocument()
	})

	it('does not turn on the authenticator app when the user cancels the setup', async () => {
		renderTwoStep(factors({}))

		fireEvent.click(screen.getByRole('button', { name: 'Add an authenticator app' }))

		const code = await screen.findByLabelText('Verification code')

		fireEvent.change(code, { target: { value: '123456' } })

		// A click from a script submits the form before React removes it. A click
		// from a pointer or a key lets React remove the form first.
		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

		expect(
			await screen.findByRole('button', { name: 'Add an authenticator app' }),
		).toBeInTheDocument()

		expect(startTotpSetup).toHaveBeenCalledOnce()

		expect(confirmTotp).not.toHaveBeenCalled()
	})

	it('shows that the button is busy while the gateway checks the code', async () => {
		let finish: () => void = () => {}

		vi.mocked(confirmTotp).mockReturnValueOnce(
			new Promise((resolve) => {
				finish = () => resolve(undefined)
			}),
		)

		renderTwoStep(factors({}))

		fireEvent.click(screen.getByRole('button', { name: 'Add an authenticator app' }))

		fireEvent.change(await screen.findByLabelText('Verification code'), {
			target: { value: '123456' },
		})

		const button = screen.getByRole('button', { name: 'Enable' })

		await act(async () => {
			fireEvent.click(button)
		})

		expect(button).toHaveAttribute('aria-busy', 'true')

		await act(async () => finish())

		expect(
			await screen.findByRole('button', { name: 'Add an authenticator app' }),
		).toBeInTheDocument()
	})

	/** Opens the setup of the authenticator app, and gives the code field. */
	async function openSetup() {
		fireEvent.click(screen.getByRole('button', { name: 'Add an authenticator app' }))

		return screen.findByLabelText('Verification code')
	}

	it('moves the focus into the setup, and back to "Add" on a cancel', async () => {
		renderTwoStep(factors({}))

		expect(screen.getByRole('button', { name: 'Add an authenticator app' })).not.toHaveFocus()

		await openSetup()

		expect(screen.getByRole('button', { name: 'Copy the key' })).toHaveFocus()

		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

		expect(await screen.findByRole('button', { name: 'Add an authenticator app' })).toHaveFocus()
	})

	it('moves the focus to "Add" after the removal of an authenticator app', async () => {
		// The removal ends after the page reads the new factors.
		vi.mocked(removeTotp).mockReturnValue(new Promise(() => {}))

		const { update } = renderTwoStep(factors({ enabled: true, totp: true }))

		fireEvent.click(screen.getByRole('button', { name: 'Remove the authenticator app' }))

		fireEvent.click(
			within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
		)

		await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

		update(factors({}))

		expect(screen.getByRole('button', { name: 'Add an authenticator app' })).toHaveFocus()
	})

	it('moves the focus to the new authenticator app after its setup', async () => {
		const { update } = renderTwoStep(factors({}))

		await openSetup()

		update(factors({ enabled: true, totp: true }))

		expect(screen.getByRole('button', { name: 'Remove the authenticator app' })).toHaveFocus()
	})

	it.each([
		['on its field', 400, true],
		['over its field, when the refusal is not about the code', 403, false],
	])('shows a refused code of the setup %s', async (_, status, invalid) => {
		vi.mocked(confirmTotp).mockRejectedValueOnce(new RequestError('Refused.', status))

		renderTwoStep(factors({}))

		const code = await openSetup()

		// A whole code in one edit, as a paste or an autofill, needs no press of the button.
		fireEvent.change(code, { target: { value: '123456' } })

		expect(code.closest('form')).toContainElement(await screen.findByText('Refused.'))

		expect(screen.queryAllByRole('alert')).toHaveLength(invalid ? 0 : 1)

		if (invalid) {
			expect(code).toBeInvalid()

			expect(code).toHaveAccessibleDescription('Refused.')
		} else expect(code).toBeValid()
	})

	it.each([
		['Enable email codes', 'Email codes', setEmailCodes],
		['Add an authenticator app', 'Authenticator app', startTotpSetup],
		['Create codes', 'Recovery codes', generateRecoveryCodes],
	])('shows a refusal of "%s" under the heading "%s"', async (button, heading, request) => {
		vi.mocked(request).mockRejectedValueOnce(new Error('Not now.'))

		renderTwoStep(factors({ enabled: true, passkeys: 1 }))

		fireEvent.click(screen.getByRole('button', { name: button }))

		const error = await screen.findByText('Not now.')

		const above = screen
			.getAllByRole('heading')
			.filter((each) => each.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING)

		expect(above.at(-1)).toHaveTextContent(heading)
	})

	it('confirms "Disable" in the neutral color, as for new recovery codes', async () => {
		renderTwoStep(factors({ enabled: true, email: true, recovery_codes: 8 }))

		/** Opens a confirmation, and gives the classes of its confirm button. */
		const confirmClass = async (button: string, confirm: string) => {
			fireEvent.click(screen.getByRole('button', { name: button }))

			const dialog = within(await screen.findByRole('alertdialog'))

			const { className } = dialog.getByRole('button', { name: confirm })

			fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))

			await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

			return className
		}

		expect(await confirmClass('Disable email codes', 'Disable')).toBe(
			await confirmClass('Create new codes', 'Create new codes'),
		)
	})

	it('gives the count of one recovery code in the singular', () => {
		renderTwoStep(factors({ enabled: true, recovery_codes: 1 }))

		expect(screen.getByText('You have 1 unused recovery code.')).toBeInTheDocument()
	})

	it('gives the count of more recovery codes in the plural', () => {
		renderTwoStep(factors({ enabled: true, recovery_codes: 8 }))

		expect(screen.getByText('You have 8 unused recovery codes.')).toBeInTheDocument()
	})

	it('shows "Disable" in the neutral color, as the user can enable the codes again', () => {
		renderTwoStep(factors({ enabled: true, email: true, recovery_codes: 8 }))

		const { className } = screen.getByRole('button', { name: 'Create new codes' })

		expect(screen.getByRole('button', { name: 'Disable email codes' })).toHaveAttribute(
			'class',
			className,
		)
	})

	it('replaces the recovery codes only after the user confirms', async () => {
		vi.mocked(generateRecoveryCodes).mockResolvedValue(['new-code'])

		renderTwoStep(factors({ enabled: true, passkeys: 1, recovery_codes: 8 }))

		fireEvent.click(screen.getByRole('button', { name: 'Create new codes' }))

		const dialog = await screen.findByRole('alertdialog')

		expect(generateRecoveryCodes).not.toHaveBeenCalled()

		fireEvent.click(within(dialog).getByRole('button', { name: 'Create new codes' }))

		expect(await screen.findByText('new-code')).toBeInTheDocument()
	})

	it.each([
		['Copied', () => Promise.resolve()],
		['Copy failed', () => Promise.reject(new Error('denied'))],
	])('copies the new recovery codes, and the button then says "%s"', async (result, write) => {
		const writeText = vi.fn(write)

		vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })

		vi.mocked(generateRecoveryCodes).mockResolvedValue(['first-code', 'second-code'])

		renderTwoStep(factors({ enabled: true, passkeys: 1 }))

		fireEvent.click(screen.getByRole('button', { name: 'Create codes' }))

		fireEvent.click(await screen.findByRole('button', { name: 'Copy codes' }))

		expect(await screen.findByRole('button', { name: result })).toBeInTheDocument()

		expect(writeText).toHaveBeenCalledWith('first-code\nsecond-code')
	})

	it('does not show the recovery codes again after the user turns two-factor authentication off and on', async () => {
		vi.mocked(generateRecoveryCodes).mockResolvedValue(['first-code'])

		const { update } = renderTwoStep(factors({ enabled: true, email: false, passkeys: 1 }))

		fireEvent.click(screen.getByRole('button', { name: 'Create codes' }))

		expect(await screen.findByText('first-code')).toBeInTheDocument()

		update(factors({}))

		update(factors({ enabled: true, email: false, passkeys: 1 }))

		expect(screen.queryByText('first-code')).not.toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Create codes' })).toBeInTheDocument()
	})

	it('does not show the recovery codes again after the user leaves the page and comes back', async () => {
		vi.mocked(generateRecoveryCodes).mockResolvedValue(['first-code'])

		const { leaveAndReturn } = renderTwoStep(factors({ enabled: true, email: false, passkeys: 1 }))

		fireEvent.click(screen.getByRole('button', { name: 'Create codes' }))

		expect(await screen.findByText('first-code')).toBeInTheDocument()

		leaveAndReturn()

		expect(screen.queryByText('first-code')).not.toBeInTheDocument()
	})
})
