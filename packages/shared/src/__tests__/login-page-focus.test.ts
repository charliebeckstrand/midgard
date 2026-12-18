// @vitest-environment jsdom
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { LocaleProviderProps } from 'ui/providers/locale'
import { LocaleProvider } from 'ui/providers/locale'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LoginPage } from '../auth/login-page'
import { catalogs } from '../locale/catalogs'

const query = vi.hoisted(() => ({ search: '' }))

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

async function renderPage(search: string) {
	query.search = search

	// The third argument gives the children, which the props type requires.
	const props = { locale: 'en', catalogs } as LocaleProviderProps

	await act(async () => root.render(createElement(LocaleProvider, props, createElement(LoginPage))))
}

describe('LoginPage notice focus', () => {
	// The notice shows when the page loads, so the focus goes to the first field under it.
	it.each(['error=oauth_failed', 'expired=true'])(
		'moves the focus to the email field when the user dismisses the notice of ?%s',
		async (search) => {
			await renderPage(search)

			const close = host.querySelector('[data-slot="alert-close"]') as HTMLButtonElement

			close.focus()

			await act(async () => close.click())

			expect(host.querySelector('[role="alert"]')).toBeNull()

			expect(document.activeElement).toBe(host.querySelector('input[name="email"]'))
		},
	)
})
