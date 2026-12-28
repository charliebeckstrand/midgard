import { afterEach, describe, expect, it } from 'vitest'
import { StackedLayout } from '../../../layouts'
import { frames, getSlot, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * `stickyHeader` of a StackedLayout keeps the header at the top while the page
 * scrolls, and the page keeps a scroll into view clear of it.
 *
 * Rides the real browser because jsdom loads no stylesheet and lays nothing out.
 */

afterEach(() => window.scrollTo(0, 0))

async function scrollPast(stickyHeader?: boolean) {
	const { container } = renderUI(
		<StackedLayout stickyHeader={stickyHeader} header={<div className="h-16">Header</div>}>
			<div className="h-[3000px]">Content</div>
		</StackedLayout>,
	)

	await frames()

	const start = getSlot(container, 'header').getBoundingClientRect().top

	window.scrollBy(0, 500)

	await frames()

	return { header: getSlot(container, 'header'), start }
}

describe('the header of a StackedLayout (real browser)', () => {
	it('stays at the top of the page with stickyHeader', async () => {
		const { header } = await scrollPast(true)

		expect(header.getBoundingClientRect().top).toBeNear(0, HALF_PIXEL)

		expect(getComputedStyle(header).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')

		expect(document.documentElement.style.scrollPaddingTop).toBe('64px')
	})

	it('scrolls with the page by default', async () => {
		const { header, start } = await scrollPast()

		expect(header.getBoundingClientRect().top).toBeNear(start - 500, HALF_PIXEL)

		expect(document.documentElement.style.scrollPaddingTop).toBe('')
	})
})
