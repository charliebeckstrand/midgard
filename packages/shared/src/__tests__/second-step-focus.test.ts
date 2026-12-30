// @vitest-environment jsdom
import { Fragment, StrictMode, act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { LocaleProviderProps } from 'ui/providers/locale'
import { LocaleProvider } from 'ui/providers/locale'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bifrost } from '../auth/bifrost'
import { SecondStep } from '../auth/second-step'
import type { SecondFactorMethod } from '../auth/second-step-request'
import { catalogs } from '../locale/catalogs'

vi.mock('../auth/bifrost', () => ({ bifrost: { POST: vi.fn() } }))

// React asks for this flag before it lets `act` flush the work of a test.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root

let host: HTMLElement

beforeEach(() => {
	host = document.body.appendChild(document.createElement('div'))

	root = createRoot(host)
})

async function renderStep(methods: SecondFactorMethod[], autoFocus?: boolean) {
	// The third argument gives the children, which the props type requires.
	const props = { locale: 'en', catalogs } as LocaleProviderProps

	const step = createElement(SecondStep, {
		methods,
		onVerified: vi.fn(),
		onCancel: vi.fn(),
		cancelLabel: 'Cancel',
		autoFocus,
		render: (title, form) => createElement(Fragment, null, createElement('h1', null, title), form),
	})

	await act(async () =>
		root.render(createElement(LocaleProvider, props, createElement(StrictMode, null, step))),
	)
}

afterEach(() => {
	act(() => root.unmount())

	host.remove()
})

const field = () => host.querySelector('input[name="code"]') as HTMLInputElement

const button = (name: string) =>
	[...host.querySelectorAll('button')].find(
		(each) => each.textContent === name,
	) as HTMLButtonElement

/** Puts `value` in the field with one edit, as a key or an autofill does. */
async function editField(value: string) {
	await act(async () => {
		const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

		setValue?.call(field(), value)

		field().dispatchEvent(new Event('input', { bubbles: true }))
	})
}

/** Types a code and sends it from the submit button, as a keyboard user does. */
async function sendCode(code: string) {
	act(() => field().focus())

	// One edit for each key, because a whole code in one edit submits the form.
	for (let end = 1; end <= code.length; end++) await editField(code.slice(0, end))

	const submit = button('Continue')

	await act(async () => {
		submit.focus()

		submit.click()
	})

	return submit
}

/** Presses the switch between the two kinds of code from the keyboard. */
async function switchCode(name: string) {
	const control = button(name)

	await act(async () => {
		control.focus()

		control.click()
	})

	return control
}

describe('SecondStep code switch focus', () => {
	beforeEach(async () => {
		vi.mocked(bifrost.POST).mockResolvedValue({
			response: new Response(null, { status: 400 }),
			error: { message: 'That code or passkey was not accepted' },
		} as never)

		await renderStep(['totp', 'recovery_code'])
	})

	it('keeps the focus on the switch, and clears the field', async () => {
		await sendCode('123456')

		const control = await switchCode('Use a recovery code')

		expect(document.activeElement).toBe(control)

		expect(control.textContent).toBe('Use your authenticator app')

		expect(field().value).toBe('')

		expect(field().getAttribute('autocomplete')).toBe('off')

		expect(field().hasAttribute('inputmode')).toBe(false)
	})

	it('switches back to the authenticator code on the same switch', async () => {
		await switchCode('Use a recovery code')

		const control = await switchCode('Use your authenticator app')

		expect(document.activeElement).toBe(control)

		expect(control.textContent).toBe('Use a recovery code')

		expect(field().getAttribute('autocomplete')).toBe('one-time-code')

		expect(field().getAttribute('inputmode')).toBe('numeric')
	})

	it('shows a refused code on the field, and clears it with a switch', async () => {
		await sendCode('123456')

		expect(host.querySelector('[role="alert"]')).toBeNull()

		expect(field().getAttribute('aria-invalid')).toBe('true')

		expect(document.activeElement).toBe(field())

		const message = document.getElementById(field().getAttribute('aria-describedby') ?? '')

		expect(message?.textContent).toBe('That code was not accepted. Try again.')

		await switchCode('Use a recovery code')

		expect(field().getAttribute('aria-invalid')).not.toBe('true')

		expect(host.textContent).not.toContain('That code was not accepted.')
	})

	it('shows a refused code in place of the error of an earlier try', async () => {
		vi.mocked(bifrost.POST).mockRejectedValueOnce(new TypeError('Failed to fetch'))

		await sendCode('123456')

		expect(host.querySelector('[role="alert"]')).not.toBeNull()

		await sendCode('123456')

		expect(host.querySelector('[role="alert"]')).toBeNull()

		expect(host.textContent).toContain('That code was not accepted.')
	})

	it('returns the focus to the submit button after a switch while the alert shows', async () => {
		vi.mocked(bifrost.POST).mockResolvedValue({
			response: new Response(null, { status: 429 }),
			error: { message: 'Too many wrong tries' },
		} as never)

		const submit = await sendCode('123456')

		await switchCode('Use a recovery code')

		const close = host.querySelector('[data-slot="alert-close"]') as HTMLButtonElement

		await act(async () => {
			close.focus()

			close.click()
		})

		expect(host.querySelector('[role="alert"]')).toBeNull()

		expect(document.activeElement).toBe(submit)
	})
})

describe('SecondStep first focus', () => {
	beforeEach(() => {
		vi.mocked(bifrost.POST).mockResolvedValue({
			response: new Response(null, { status: 204 }),
		} as never)
	})

	it('focuses the code field when it takes the place of a control', async () => {
		await renderStep(['email', 'passkey'], true)

		expect(document.activeElement).toBe(field())
	})

	it('focuses the passkey button when no field shows', async () => {
		await renderStep(['passkey', 'recovery_code'], true)

		expect(document.activeElement).toBe(button('Use an existing passkey'))
	})

	it('takes no focus when the page opens with it', async () => {
		await renderStep(['email', 'passkey'])

		expect(document.activeElement).toBe(document.body)
	})
})

describe('SecondStep passkey', () => {
	it('asks for one passkey for a double press of the button, and works again after a refusal', async () => {
		let answer = (_: unknown) => {}

		vi.mocked(bifrost.POST).mockReset()

		vi.mocked(bifrost.POST).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}) as never,
		)

		await renderStep(['passkey'])

		const control = button('Use an existing passkey')

		const press = () => act(async () => control.click())

		await press()

		await press()

		expect(bifrost.POST).toHaveBeenCalledTimes(1)

		await act(async () =>
			answer({ response: new Response(null, { status: 400 }), error: { message: 'Refused' } }),
		)

		await press()

		expect(bifrost.POST).toHaveBeenCalledTimes(2)
	})
})

describe('SecondStep emailed code', () => {
	/** Answers the send of a code with `send`, and each proof as wrong. */
	function stubSend(send: { status: number; code?: string; message?: string }) {
		vi.mocked(bifrost.POST).mockReset()

		vi.mocked(bifrost.POST).mockImplementation((async (path: string) =>
			path === '/auth/session/verify/email'
				? { response: new Response(null, { status: send.status }), error: send }
				: {
						response: new Response(null, { status: 400 }),
						error: { message: 'That code or passkey was not accepted' },
					}) as never)
	}

	const sends = () =>
		vi.mocked(bifrost.POST).mock.calls.filter(([path]) => path === '/auth/session/verify/email')

	const alert = () => host.querySelector('[role="alert"]')

	it('sends one code when it shows, and says where it went', async () => {
		stubSend({ status: 204 })

		await renderStep(['email', 'passkey'])

		expect(sends()).toHaveLength(1)

		expect(host.querySelector('h1')?.textContent).toBe('Check your email')

		expect(host.textContent).toContain('Enter the 6-digit code we sent to your email.')

		expect(alert()).toBeNull()
	})

	it('sends no code to a user who does not have emailed codes', async () => {
		stubSend({ status: 204 })

		await renderStep(['totp'])

		expect(sends()).toHaveLength(0)
	})

	it('gives the typed code without its spaces as the proof', async () => {
		stubSend({ status: 204 })

		await renderStep(['email'])

		await sendCode('123 456')

		expect(bifrost.POST).toHaveBeenLastCalledWith('/auth/session/verify', {
			body: { email_code: '123456' },
		})
	})

	it('sends an autofilled code with no press of the button', async () => {
		stubSend({ status: 204 })

		await renderStep(['email'])

		await editField('123456')

		expect(bifrost.POST).toHaveBeenLastCalledWith('/auth/session/verify', {
			body: { email_code: '123456' },
		})
	})

	it('waits for the button when six digits fill the recovery code field', async () => {
		stubSend({ status: 204 })

		await renderStep(['recovery_code'])

		await editField('123456')

		expect(bifrost.POST).not.toHaveBeenCalled()
	})

	it('shows no error when a reload finds a code from the last minute', async () => {
		stubSend({ status: 429, code: 'email_recently_sent', message: 'Try again in a minute.' })

		await renderStep(['email'])

		expect(alert()).toBeNull()

		await act(async () => button('Send a new code').click())

		expect(alert()?.textContent).toContain('Try again in a minute.')

		// The code of the last minute still works.
		expect(host.querySelector('[role="status"]')?.textContent).toBe(
			'Enter the 6-digit code we sent to your email.',
		)
	})

	it.each([
		['the gateway fails', () => stubSend({ status: 500 })],
		[
			'the connection is lost',
			() => vi.mocked(bifrost.POST).mockReset().mockRejectedValue(new TypeError('Failed to fetch')),
		],
	])('shows that the code did not go out when %s', async (_, failSend) => {
		failSend()

		await renderStep(['email'])

		expect(alert()?.textContent).toContain('The code was not sent. Try again.')

		// The form does not say that a code went out.
		expect(host.querySelector('[role="status"]')?.textContent).toBe('')

		stubSend({ status: 204 })

		await act(async () => button('Send a new code').click())

		expect(host.querySelector('[role="status"]')?.textContent).toBe(
			'Enter the new code we sent to your email.',
		)
	})

	it('says when a new code goes out', async () => {
		stubSend({ status: 204 })

		await renderStep(['email'])

		await act(async () => button('Send a new code').click())

		expect(sends()).toHaveLength(2)

		expect(host.querySelector('[role="status"]')?.textContent).toBe(
			'Enter the new code we sent to your email.',
		)
	})

	it('sends one new code for a double press of the button', async () => {
		stubSend({ status: 204 })

		await renderStep(['email'])

		let sent = (_: unknown) => {}

		// The second press comes while the first send runs.
		vi.mocked(bifrost.POST).mockReturnValueOnce(
			new Promise((resolve) => {
				sent = resolve
			}) as never,
		)

		const control = button('Send a new code')

		await act(async () => control.click())

		await act(async () => control.click())

		expect(sends()).toHaveLength(2)

		await act(async () => sent({ response: new Response(null, { status: 204 }) }))

		await act(async () => control.click())

		expect(sends()).toHaveLength(3)
	})

	it('changes the title with the method, and keeps the focus on the switch', async () => {
		stubSend({ status: 204 })

		await renderStep(['email', 'totp', 'recovery_code'])

		const control = await switchCode('Use a recovery code')

		expect(document.activeElement).toBe(control)

		expect(control.textContent).toBe('Use your authenticator app')

		expect(host.querySelector('h1')?.textContent).toBe('Confirm that it is you')

		await switchCode('Use the code from your email')

		expect(host.querySelector('h1')?.textContent).toBe('Check your email')

		// A return to the emailed code keeps the code in the inbox.
		expect(sends()).toHaveLength(1)
	})
})
