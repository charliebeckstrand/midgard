import { describe, expect, it } from 'vitest'
import { isWebAddress, isWebsite } from '../../schemas/place'

describe('isWebAddress', () => {
	it('takes http and https', () => {
		expect(isWebAddress('https://example.com')).toBe(true)

		expect(isWebAddress('http://example.com/a?b=c')).toBe(true)
	})

	it.each(['katzs.com', 'www.katzs.com:8080/menu?day=1', 'münchen.de'])(
		'takes %s, which has no scheme',
		(value) => {
			expect(isWebAddress(value)).toBe(true)
		},
	)

	it.each(['katzs', 'localhost:3000', 'me@katzs.com', 'mailto:me@katzs.com', 'katzs.com menu'])(
		'refuses %s, which has no scheme and is not a website',
		(value) => {
			expect(isWebAddress(value)).toBe(false)
		},
	)

	it('refuses every other scheme, and anything that is not an address', () => {
		expect(isWebAddress('javascript:alert(1)')).toBe(false)

		expect(isWebAddress('data:text/html,<script>')).toBe(false)

		expect(isWebAddress('ftp://example.com')).toBe(false)

		expect(isWebAddress('https://')).toBe(false)
	})
})

describe('isWebsite', () => {
	it('takes an address with a top-level domain, with or without a scheme', () => {
		expect(isWebsite('example.com')).toBe(true)

		expect(isWebsite('https://example.com')).toBe(true)

		expect(isWebsite('http://www.example.co.uk/menu')).toBe(true)

		expect(isWebsite('https://xn--e1afmkfd.xn--p1ai')).toBe(true)
	})

	it('refuses a host with no top-level domain, and anything that is not an address', () => {
		expect(isWebsite('https://')).toBe(false)

		expect(isWebsite('https://example')).toBe(false)

		expect(isWebsite('https://example.')).toBe(false)

		expect(isWebsite('http://localhost:3000')).toBe(false)

		expect(isWebsite('http://192.168.0.1')).toBe(false)

		expect(isWebsite('ftp://example.com')).toBe(false)
	})
})
