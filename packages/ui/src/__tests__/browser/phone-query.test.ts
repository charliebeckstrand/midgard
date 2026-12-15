import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { PHONE_QUERY } from '../../utilities/media-query'

/**
 * A narrow window with a mouse is not a phone, so a desktop reader who makes
 * the window narrow keeps the desktop surfaces. `coarse/phone-query.test.ts`
 * checks the touch screen.
 */
describe('a window with a mouse below the sm breakpoint', () => {
	beforeAll(() => page.viewport(639, 844))

	it('does not match the phone query', () => {
		expect(matchMedia(PHONE_QUERY).matches).toBe(false)
	})
})
