// @vitest-environment jsdom
// `serverMarkup` parses the server markup into a DOM node.

import { describe, expect, it } from 'vitest'
import { serverMarkup } from '../../__tests__/helpers/hydrate.tsx'
import ClampedRange from '../pages/components/slider/clamped-range.tsx'

// The value text of each thumb is the text of a time, which waits for
// hydration. The prerender gives no value text, so hydration adds the times and
// changes no text that the server wrote.

describe('Slider clamped range example in the prerender', () => {
	it('gives each thumb its value and no value text', () => {
		const thumbs = [...serverMarkup(<ClampedRange />).querySelectorAll('[role="slider"], input')]

		expect(thumbs.map((thumb) => thumb.getAttribute('aria-valuenow'))).toContain('9')

		for (const thumb of thumbs) expect(thumb).not.toHaveAttribute('aria-valuetext')
	})
})
