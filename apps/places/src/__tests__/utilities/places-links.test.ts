import { describe, expect, it } from 'vitest'
import { directionsHref, websiteHost, websiteHref } from '../../utilities/places-links'
import { placeAt } from '../fixtures'

describe('directionsHref', () => {
	it('names the coordinates of the place, the latitude first', () => {
		expect(directionsHref(placeAt('a', [-9.2032, 38.6975]))).toBe(
			'https://www.google.com/maps/dir/?api=1&destination=38.6975,-9.2032',
		)
	})
})

describe('websiteHref', () => {
	it.each([
		['https://katz.com/menu?day=1', 'https://katz.com/menu?day=1'],
		['https:/katz.com/menu', 'https://katz.com/menu'],
		['https:katz.com', 'https://katz.com/'],
		['katz.com/menu', 'https://katz.com/menu'],
		['katz.com:8080', 'https://katz.com:8080/'],
	])('opens %s at %s', (url, href) => {
		expect(websiteHref(url)).toBe(href)
	})
})

describe('websiteHost', () => {
	it.each([
		['https://www.pasteisdebelem.pt/en/', 'pasteisdebelem.pt'],
		['http://powells.com', 'powells.com'],
		['HTTPS://WWW.Powells.com/?q=1', 'Powells.com'],
		['https://shop.example.com?table=2', 'shop.example.com'],
		['https://example.com#menu', 'example.com'],
		['https:/katz.com/menu', 'katz.com'],
		['https:katz.com', 'katz.com'],
		['katz.com', 'katz.com'],
		['www.katz.com/menu', 'katz.com'],
		['https://www.münchen.de/', 'münchen.de'],
	])('reads %s as %s', (url, host) => {
		expect(websiteHost(url)).toBe(host)
	})
})
