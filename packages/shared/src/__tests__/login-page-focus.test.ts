// @vitest-environment jsdom
import type { Factors } from 'auth'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { LocaleProviderProps } from 'ui/providers/locale'
import { LocaleProvider } from 'ui/providers/locale'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LoginPage } from '../auth/login-page'
// The page loads this module for the second step. This import loads it before the test.
import '../auth/second-step'
import { catalogs } from '../locale/catalogs'

const query = vi.hoisted(() => ({ search: '' }))

vi.mock('../auth/bifrost', () => ({
	bifrost: { POST: vi.fn(async () => ({ response: new Response(null, { status: 204 }) })) },
}))

vi.mock('next/navigation', () => ({
	useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
	useSearchParams: () => new URLSearchParams(query.search),
}))

// React asks for this flag before it lets `act` flush the work of a test.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root

let host: HTMLElement

beforeEach(() => {
	host = document.body.appendChild(document.createElement('div'))

	root = createRoot(host)
})

afterEach(() => {
	act(() => root.unmount())

	host.remove()
})

async function renderPage(search: string, factors?: Factors) {
	query.search = search

	// The third argument gives the children, which the props type requires.
	const props = { locale: 'en', catalogs } as LocaleProviderProps

	await act(async () =>
		root.render(createElement(LocaleProvider, props, createElement(LoginPage, { factors }))),
	)

	// Next loads the step with a lazy import. Drain the load in act so that
	// the test reads the committed field, even on a busy machine.
	await act(async () => vi.dynamicImportSettled())
}

describe('LoginPage notice focus', () => {
	// The notice shows when the page loads, so the focus goes to the first field under it.
	it.each(['error=oauth_failed', 'expired=true'])(
		'moves the focus to the email field when the user dismisses the notice of ?%s',
		async (search) => {
			await renderPage(search)

			const close = host.querySelector('[data-slot="alert-close"]') as HTMLButtonElement

			await act(async () => {
				close.focus()

				close.click()
			})

			expect(host.querySelector('[role="alert"]')).toBeNull()

			expect(document.activeElement).toBe(host.querySelector('input[name="email"]'))
		},
	)
})

describe('LoginPage second step focus', () => {
	const factors: Factors = {
		enabled: true,
		email: true,
		passkeys: 0,
		totp: false,
		recovery_codes: 0,
	}

	const code = () => host.querySelector('input[name="code"]')

	it('focuses the code field when the second step takes the place of the sign-in', async () => {
		await renderPage('')

		await renderPage('', factors)

		expect(code()).not.toBeNull()

		expect(document.activeElement).toBe(code())
	})

	it('takes no focus when the page opens with the second step', async () => {
		await renderPage('', factors)

		expect(code()).not.toBeNull()

		expect(document.activeElement).toBe(document.body)
	})
})
