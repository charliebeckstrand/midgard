import { screen } from '@testing-library/react'
import { vi } from 'vitest'

/** Makes the screen of a test as wide as the `md` step. A test starts with the screen of a phone. */
export function mockWideScreen() {
	vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
		Object.assign(new EventTarget(), {
			matches: query === '(min-width: 48rem)',
			media: query,
			onchange: null,
			addListener() {},
			removeListener() {},
		}),
	)
}

/** The `height` of the open drawer: `full` is as high as the screen, and `fit` as high as its content. */
export function readDrawerHeight() {
	return screen
		.getByRole('dialog')
		.querySelector('[data-slot="drawer"]')
		?.getAttribute('data-height')
}
