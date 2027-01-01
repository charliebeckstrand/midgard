import { describe, expect, it } from 'vitest'
import { partyInk } from '../components/preview-picture/ink'

describe('partyInk', () => {
	it('gives the light step of a slot and of a raw color, because a picture has no dark mode', () => {
		expect(partyInk('red')).toBe('text-red-600')

		expect(partyInk('#ffcc00')).toBe('text-[#ffcc00]')

		expect(partyInk('light-dark(#30306c, #7c7cd6)')).toBe('text-[#30306c]')
	})
})
