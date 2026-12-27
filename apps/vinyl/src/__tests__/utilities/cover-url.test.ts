import { expect, it } from 'vitest'
import { coverUrl } from '../../utilities/cover-url'

it('gives the address of a copy of a cover', () => {
	expect(coverUrl({ kind: 'release', id: 'united' }, 500)).toBe(
		'https://coverartarchive.org/release/united/front-500',
	)

	expect(coverUrl({ kind: 'release-group', id: 'in-rainbows' }, 1200)).toBe(
		'https://coverartarchive.org/release-group/in-rainbows/front-1200',
	)
})

it('gives the address of a photo that is a cover', () => {
	const photo = { kind: 'photo', key: 'k', url: 'https://photos.test/k', originalUrl: '' } as const

	expect(coverUrl(photo, 500)).toBe('https://photos.test/k')
})
