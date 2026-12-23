import { describe, expect, it, vi } from 'vitest'
import { returnPath, signInPath } from '../auth/return-path'

function visit(address: string) {
	vi.stubGlobal('window', { location: new URL(address, 'https://app.example') })
}

describe('signInPath', () => {
	it.each(['/week/3?predict=1', '/users#top'])('brings the user back to %s', (page) => {
		visit(page)

		visit(signInPath())

		expect(returnPath()).toBe(page)
	})

	it('names no page for the home page', () => {
		visit('/')

		expect(signInPath()).toBe('/login')
	})
})

describe('returnPath', () => {
	it('is the home page with no `next`', () => {
		visit('/login?registered=true')

		expect(returnPath()).toBe('/')
	})

	it.each([
		'https://evil.example/',
		'//evil.example',
		'/\\evil.example',
		'/.//evil.example',
		'\t//evil.example',
		'javascript:alert(1)',
		'https://',
		'/auth/oauth/github/start?link=1',
		'/api/users',
		'/x/../auth/logout',
	])('is the home page for %j', (next) => {
		visit(`/login?${new URLSearchParams({ next })}`)

		expect(returnPath()).toBe('/')
	})

	it('opens a page whose name only starts as a path of the gateway', () => {
		visit('/login?next=/authors')

		expect(returnPath()).toBe('/authors')
	})
})
