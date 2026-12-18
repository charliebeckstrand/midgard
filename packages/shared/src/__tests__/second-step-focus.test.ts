// @vitest-environment jsdom
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { LocaleProviderProps } from 'ui/providers/locale'
import { LocaleProvider } from 'ui/providers/locale'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bifrost } from '../auth/bifrost'
import { SecondStep } from '../auth/second-step'
import { catalogs } from '../locale/catalogs'

vi.mock('../auth/bifrost', () => ({ bifrost: { POST: vi.fn() } }))

// React asks for this flag before it lets `act` flush the work of a test.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root

let host: HTMLElement

beforeEach(async () => {
	host = document.body.appendChild(document.createElement('div'))

	root = createRoot(host)

	// The third argument gives the children, which the props type requires.
	const props = { locale: 'en', catalogs } as LocaleProviderProps

	const step = createElement(SecondStep, {
		methods: ['totp', 'recovery_code'],
		onVerified: vi.fn(),
		onCancel: vi.fn(),
		cancelLabel: 'Cancel',
	})

	await act(async () => root.render(createElement(LocaleProvider, props, step)))
})

afterEach(() => {
	act(() => root.unmount())

	host.remove()
})

const field = () => host.querySelector('input[name="code"]') as HTMLInputElement

const button = (name: string) =>
	[...host.querySelectorAll('button')].find(
		(each) => each.textContent === name,
	) as HTMLButtonElement

/** Types a code and sends it from the submit button, as a keyboard user does. */
async function sendCode(code: string) {
	await act(async () => {
		field().focus()

		const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

		setValue?.call(field(), code)

		field().dispatchEvent(new Event('input', { bubbles: true }))
	})

	const submit = button('Continue')

	submit.focus()

	await act(async () => submit.click())

	return submit
}

/** Presses the switch between the two kinds of code from the keyboard. */
async function switchCode(name: string) {
	const control = button(name)

	control.focus()

	await act(async () => control.click())

	return control
}

describe('SecondStep code switch focus', () => {
	beforeEach(() => {
		vi.mocked(bifrost.POST).mockResolvedValue({
			response: new Response(null, { status: 400 }),
			error: { message: 'Wrong code' },
		} as never)
	})

	it('keeps the focus on the switch, and clears the field', async () => {
		await sendCode('123456')

		const control = await switchCode('Use a recovery code')

		expect(document.activeElement).toBe(control)

		expect(control.textContent).toBe('Use your authenticator app')

		expect(field().value).toBe('')

		expect(field().getAttribute('autocomplete')).toBe('off')
	})

	it('switches back to the authenticator code on the same switch', async () => {
		await switchCode('Use a recovery code')

		const control = await switchCode('Use your authenticator app')

		expect(document.activeElement).toBe(control)

		expect(control.textContent).toBe('Use a recovery code')

		expect(field().getAttribute('autocomplete')).toBe('one-time-code')

		expect(field().getAttribute('inputmode')).toBe('numeric')
	})

	it('returns the focus to the submit button after a switch while the error shows', async () => {
		const submit = await sendCode('123456')

		await switchCode('Use a recovery code')

		const close = host.querySelector('[data-slot="alert-close"]') as HTMLButtonElement

		close.focus()

		await act(async () => close.click())

		expect(host.querySelector('[role="alert"]')).toBeNull()

		expect(document.activeElement).toBe(submit)
	})
})
