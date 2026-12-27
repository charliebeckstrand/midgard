// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { inPlaceClick } from '../in-place-click'

/** A link with the click under test, and the pick that it calls. */
function renderLink() {
	const onPick = vi.fn()

	render(h('a', { href: '#step', onClick: inPlaceClick(onPick) }, 'Step'))

	return { onPick, link: screen.getByRole('link', { name: 'Step' }) }
}

describe('inPlaceClick', () => {
	it('picks in place of the navigation on a plain click', () => {
		const { onPick, link } = renderLink()

		expect(fireEvent.click(link)).toBe(false)

		expect(onPick).toHaveBeenCalledOnce()
	})

	it.for([
		{ metaKey: true },
		{ ctrlKey: true },
		{ shiftKey: true },
		{ altKey: true },
		{ button: 1 },
	])('leaves a click with %o to the browser', (press) => {
		const { onPick, link } = renderLink()

		expect(fireEvent.click(link, press)).toBe(true)

		expect(onPick).not.toHaveBeenCalled()
	})
})
