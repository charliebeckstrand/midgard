import { expect, it } from 'vitest'
import { returnTarget, signInAddress } from '../../utilities/return-target'

it('opens a page of the app', () => {
	expect(returnTarget('/collection/ada?genre=jazz&genre=rock#r1')).toBe(
		'/collection/ada?genre=jazz&genre=rock#r1',
	)
})

it.each([
	undefined,
	null,
	['/a', '/b'],
	'',
	'collection',
	'//example.com',
	'/\\example.com',
	'/.//example.com',
	'/\t/example.com',
	'https://example.com',
	'/login',
	'/LOGIN/discogs',
	'/api/session',
])('opens the home for %j', (next) => {
	expect(returnTarget(next)).toBe('/')
})

it('gives the reason beside the address', () => {
	expect(signInAddress('/collection/ada', 'hidden')).toBe(
		'/login?next=%2Fcollection%2Fada&error=hidden',
	)
})

it('comes back to the whole address', () => {
	const address = new URL(signInAddress('/collection/ada?a=1&b=2'), 'https://vinyl.test')

	expect(returnTarget(address.searchParams.get('next'))).toBe('/collection/ada?a=1&b=2')
})
