import { describe, expect, it } from 'vitest'
import { SidebarLayout } from '../../layouts/sidebar'
import { StackedLayout } from '../../layouts/stacked'
import { renderUI, screen } from '../helpers'

/** Paragraphs of text, with no control, taller than a box of 200 px. */
const lines = (count: number) =>
	Array.from({ length: count }, (_, index) => `Line ${index + 1}`).map((line) => (
		<p key={line}>{line}</p>
	))

/** Waits for the frame in which the hook decides, after the ref attaches or a change. */
const frames = async () => {
	await new Promise(requestAnimationFrame)

	await new Promise(requestAnimationFrame)
}

/**
 * The layouts have no box that scrolls the content: the page scrolls, and the
 * keyboard of the browser scrolls the page. So neither layout adds a Tab stop
 * around its content. An aside that scrolls on its own is a Tab stop, so a
 * keyboard can scroll text that has no control in it, also in Safari.
 *
 * Rides the real browser for the layout that decides whether a box scrolls.
 */
describe('the scroll stops of the layouts (real browser)', () => {
	it('adds no Tab stop to the body of a StackedLayout with more content than the viewport', async () => {
		renderUI(<StackedLayout className="min-h-[200px]">{lines(200)}</StackedLayout>)

		const body = screen.getByRole('main')

		await frames()

		expect(body).not.toHaveAttribute('tabindex')

		expect(getComputedStyle(body).overflowY).toBe('visible')
	})

	it('adds no Tab stop to the content column of a SidebarLayout with more content than the viewport', async () => {
		renderUI(<SidebarLayout sidebar={<a href="/home">Home</a>}>{lines(200)}</SidebarLayout>)

		const column = screen.getByRole('main').parentElement

		await frames()

		expect(column).not.toHaveAttribute('tabindex')

		expect(column && getComputedStyle(column).overflowY).toBe('visible')
	})

	it('makes an aside that scrolls a Tab stop in the inline layout', async () => {
		const { container } = renderUI(
			<div className="h-[300px] @container-size overflow-auto">
				<SidebarLayout layout="inline" sidebar={<a href="/home">Home</a>} aside={lines(60)}>
					{lines(1)}
				</SidebarLayout>
			</div>,
		)

		const aside = container.querySelector('[data-slot=sidebar-aside]')

		await expect.poll(() => aside?.getAttribute('tabindex')).toBe('0')
	})
})
