// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isNativeContextMenuRequest } from '../../utilities/native-context-menu'

describe('isNativeContextMenuRequest', () => {
	it('takes Ctrl with the secondary button only', () => {
		expect(isNativeContextMenuRequest({ ctrlKey: true, button: 2 })).toBe(true)

		expect(isNativeContextMenuRequest({ ctrlKey: false, button: 2 })).toBe(false)

		expect(isNativeContextMenuRequest({ ctrlKey: true, button: 1 })).toBe(false)

		// The secondary click that macOS makes from Ctrl and the primary button.
		expect(isNativeContextMenuRequest({ ctrlKey: true, button: 0 })).toBe(false)
	})
})
