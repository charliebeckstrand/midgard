import { createElement } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { ForgotPasswordPage } from '../auth/forgot-password-page'
import { LoginPage } from '../auth/login-page'
import { RegisterPage } from '../auth/register-page'
import { ResetPasswordPage } from '../auth/reset-password-page'
import { SecondStep } from '../auth/second-step'
import { renderInLocale } from './helpers/intl'

// The pages read the router and the query of the App Router, which a server
// render outside Next does not mount. The query holds the notice after a
// registration, or a case can set its own.
const query = vi.hoisted(() => ({ search: 'registered=true' }))

vi.mock('next/navigation', () => ({
	useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
	useSearchParams: () => new URLSearchParams(query.search),
}))

describe('LoginPage', () => {
	const page = createElement(LoginPage, { providers: ['github'] })

	it('shows its text in English', () => {
		const html = renderInLocale('en', page)

		expect(html).toContain('Sign in to your account')

		expect(html).toContain('Continue with GitHub')
	})

	// A key of `Object.prototype` is not a known code, so it reads as a sign-in that did not complete.
	it.each(['constructor', '__proto__', 'toString'])(
		'shows the failed sign-in for ?error=%s',
		(code) => {
			query.search = `error=${code}`

			onTestFinished(() => {
				query.search = 'registered=true'
			})

			expect(renderInLocale('en', page)).toContain('That sign-in did not complete. Try again.')
		},
	)
})

describe('RegisterPage', () => {
	// WCAG 1.3.5: each field that collects data about the user names its purpose.
	it('gives each field its autocomplete token', () => {
		const html = renderInLocale('en', createElement(RegisterPage, {}))

		const tokens = Object.fromEntries(
			[...html.matchAll(/<input[^>]*>/g)].map(([input]) => [
				input.match(/ name="([^"]*)"/)?.[1],
				input.match(/ autoComplete="([^"]*)"/)?.[1],
			]),
		)

		expect(tokens).toEqual({
			email: 'email',
			name: 'name',
			password: 'new-password',
			confirmPassword: 'new-password',
		})
	})
})

// An empty required field is refused by the form, and a screen reader says that it is required.
describe('the fields of each auth form', () => {
	it.each([
		['LoginPage', createElement(LoginPage, { providers: [] }), 2],
		['RegisterPage', createElement(RegisterPage, {}), 4],
		['ForgotPasswordPage', createElement(ForgotPasswordPage, {}), 1],
		['ResetPasswordPage', createElement(ResetPasswordPage, {}), 2],
		[
			'SecondStep',
			createElement(SecondStep, {
				methods: ['totp' as const],
				onVerified: vi.fn(),
				onCancel: vi.fn(),
				cancelLabel: 'Cancel',
				render: (_title, form) => form,
			}),
			1,
		],
	])('are required on %s', (_, page, count) => {
		const inputs = renderInLocale('en', page).match(/<input[^>]*>/g) ?? []

		expect(inputs).toHaveLength(count)

		for (const input of inputs) expect(input).toContain(' required=""')
	})
})

// `FormSubmit` shows the loading state of its form, and the loading state
// cancels a second activation, so a double click sends one request.
describe('the submit button of each auth form', () => {
	it.each([
		['LoginPage', createElement(LoginPage, { providers: [] })],
		['RegisterPage', createElement(RegisterPage, {})],
		[
			'SecondStep',
			createElement(SecondStep, {
				methods: ['totp' as const],
				onVerified: vi.fn(),
				onCancel: vi.fn(),
				cancelLabel: 'Cancel',
				render: (_title, form) => form,
			}),
		],
	])('is the FormSubmit of the form in %s', (_, page) => {
		const submits = renderInLocale('en', page).match(/<button[^>]* type="submit"[^>]*>/g) ?? []

		expect(submits).toHaveLength(1)

		expect(submits[0]).toContain('data-slot="form-submit"')
	})
})
