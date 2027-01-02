import { expect, it } from 'vitest'
import { renderUI, screen } from '../helpers'
import { nextPaint } from '../helpers/frames'

/**
 * The size of the edge fade of a scroll container (`core/scroll/fade.ts`).
 *
 * Rides the real browser because jsdom runs no scroll-driven animation.
 */

it.for([
	{ name: 'its own size', className: '', size: 24 },
	{ name: 'the size of `--scroll-fade-size`', className: '[--scroll-fade-size:5rem]', size: 80 },
])('fades each edge over $name', async ({ className, size }) => {
	renderUI(
		<div data-testid="scroller" className={`scroll-fade-block h-50 overflow-y-auto ${className}`}>
			<div className="h-250" />
		</div>,
	)

	const scroller = screen.getByTestId('scroller')

	const style = getComputedStyle(scroller)

	const readFade = () =>
		['--scroll-fade-start', '--scroll-fade-end'].map((edge) => style.getPropertyValue(edge))

	await nextPaint()

	expect(readFade()).toEqual(['0px', `${size}px`])

	scroller.scrollTop = 400

	await nextPaint()

	expect(readFade()).toEqual([`${size}px`, `${size}px`])

	scroller.scrollTop = scroller.scrollHeight

	await nextPaint()

	expect(readFade()).toEqual([`${size}px`, '0px'])

	expect(style.maskImage).toContain(`${size}px`)

	// An item that takes the focus stops clear of the fade.
	expect(style.scrollPaddingBlock).toBe(`${size}px`)
})
