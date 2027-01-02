import { describe, expect, it } from 'vitest'
import { partyInk } from '../components/preview-picture/ink'

describe('partyInk', () => {
	it('gives the light step of a slot and of a raw color, because a picture has no dark mode', () => {
		expect(partyInk('red')).toEqual({ tw: 'text-red-600' })

		expect(partyInk('#ffcc00')).toEqual({ style: { color: '#ffcc00' } })

		expect(partyInk('light-dark(#30306c, #7c7cd6)')).toEqual({ style: { color: '#30306c' } })
	})

	it('keeps a raw color that has spaces whole', () => {
		expect(partyInk('rgb(255, 204, 0)')).toEqual({ style: { color: 'rgb(255, 204, 0)' } })

		expect(partyInk('light-dark(rgb(48, 48, 108), #fff)')).toEqual({
			style: { color: 'rgb(48, 48, 108)' },
		})
	})
})
