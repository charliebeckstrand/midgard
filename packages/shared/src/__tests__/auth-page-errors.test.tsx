// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentType } from 'react'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { ForgotPasswordPage } from '../auth/forgot-password-page'
import { LoginPage } from '../auth/login-page'
import { RegisterPage } from '../auth/register-page'
import { ResetPasswordPage } from '../auth/reset-password-page'

vi.mock('next/navigation', () => ({
	useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
	useSearchParams: () => new URLSearchParams(),
}))

/** The value that a test types in each field that the page has. */
const VALUES = {
	Email: 'a@example.com',
	'Full name': 'Ann',
	Password: 'my-password',
	'New password': 'my-password',
	'Confirm password': 'my-password',
}

/** Submits `Page` to a gateway that refuses it, and gives the labels of its invalid fields. */
async function refuse(Page: ComponentType, submit: string, status: number, code?: string) {
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => Response.json({ message: 'Refused.', code }, { status })),
	)

	render(<Page />, { wrapper: UIProvider })

	const fields = Object.entries(VALUES).flatMap(([label, value]) => {
		const field = screen.queryByLabelText(label)

		if (field) fireEvent.change(field, { target: { value } })

		return field ? [{ label, field }] : []
	})

	fireEvent.click(screen.getByRole('button', { name: submit }))

	await waitFor(() => expect(screen.getAllByText('Refused.')).toHaveLength(1))

	return fields
		.filter(({ field }) => field.getAttribute('aria-invalid') === 'true')
		.map(({ label }) => label)
}

describe('the refusal of an auth page', () => {
	it.each([
		['RegisterPage', RegisterPage, 'Create account', 400, 'password_breached', 'Password'],
		[
			'ResetPasswordPage',
			ResetPasswordPage,
			'Set password',
			400,
			'password_breached',
			'New password',
		],
		['ForgotPasswordPage', ForgotPasswordPage, 'Send link', 400, 'invalid_request', 'Email'],
	])('shows on its field on the %s', async (_, Page, submit, status, code, label) => {
		expect(await refuse(Page, submit, status, code)).toEqual([label])

		expect(screen.getByLabelText(label)).toHaveAccessibleDescription('Refused.')
	})

	it.each([
		// A field would tell which of the two values was wrong.
		['LoginPage', LoginPage, 'Sign in', 401, 'invalid_credentials'],
		['RegisterPage', RegisterPage, 'Create account', 400, 'turnstile_failed'],
		['ResetPasswordPage', ResetPasswordPage, 'Set password', 400, 'link_expired'],
		['ForgotPasswordPage', ForgotPasswordPage, 'Send link', 400, 'unknown_origin'],
		['ForgotPasswordPage', ForgotPasswordPage, 'Send link', 429, 'too_many_emails'],
	])('shows on no field of the %s when it is about none', async (_, Page, submit, status, code) => {
		expect(await refuse(Page, submit, status, code)).toEqual([])
	})
})

describe('the passkey button of the LoginPage', () => {
	it('asks for one passkey for a double press, and works again after a refusal', async () => {
		const fetch = vi.fn(async () => Response.json({ message: 'Refused.' }, { status: 400 }))

		vi.stubGlobal('fetch', fetch)

		render(<LoginPage />, { wrapper: UIProvider })

		const passkey = screen.getByRole('button', { name: 'Sign in with a passkey' })

		fireEvent.click(passkey)

		fireEvent.click(passkey)

		await waitFor(() => expect(passkey).not.toHaveAttribute('aria-busy', 'true'))

		expect(fetch).toHaveBeenCalledTimes(1)

		fireEvent.click(passkey)

		await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
	})
})
