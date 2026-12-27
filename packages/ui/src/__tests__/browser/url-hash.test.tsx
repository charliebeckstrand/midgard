import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { renderUI, screen, waitFor } from '../helpers'

/**
 * Real-browser check of the hash reset in `browser/setup/index.ts`. One page
 * serves each file of an instance. Thus the hash of a link that a case follows
 * stays in the URL until the setup clears it.
 */
describe('a hash that a case leaves in the URL', { shuffle: false }, () => {
	it('is there when its case ends', async () => {
		renderUI(<a href="#left">Left</a>)

		await userEvent.click(screen.getByRole('link'))

		await waitFor(() => expect(location.hash).toBe('#left'))
	})

	it('is gone in the next case', () => {
		expect(location.hash).toBe('')
	})
})
