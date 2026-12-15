import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { PHONE_QUERY } from '../../../utilities/media-query'

/**
 * The phone query matches a touch screen narrower than the `sm` breakpoint, as
 * the `max-sm:` prefix of the CSS does. The coarse project gives the touch
 * screen, so these cases check the width. `browser/phone-query.test.ts` checks
 * a narrow window with a mouse.
 */
describe('a touch screen below the sm breakpoint', () => {
	beforeAll(() => page.viewport(639, 844))

	it('matches the phone query', () => {
		expect(matchMedia(PHONE_QUERY).matches).toBe(true)
	})
})

describe('a touch screen at the sm breakpoint', () => {
	beforeAll(() => page.viewport(640, 844))

	it('does not match the phone query', () => {
		expect(matchMedia(PHONE_QUERY).matches).toBe(false)
	})
})
