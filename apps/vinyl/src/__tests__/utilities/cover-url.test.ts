import { expect, it } from 'vitest'
import { coverUrl } from '../../utilities/cover-url'

it('gives the address of a copy of a cover, and of the full picture', () => {
	expect(coverUrl({ kind: 'release', id: 'united' }, 500)).toBe(
		'https://coverartarchive.org/release/united/front-500',
	)

	expect(coverUrl({ kind: 'release-group', id: 'in-rainbows' })).toBe(
		'https://coverartarchive.org/release-group/in-rainbows/front',
	)
})
