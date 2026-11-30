import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { SidebarLayout, SidebarLayoutBody } from '../../layouts/sidebar'
import { StackedLayout, StackedLayoutBody } from '../../layouts/stacked'
import { renderUI, screen } from '../helpers'

/** Paragraphs of text, with no control, taller than a box of 200 px. */
const lines = (count: number) =>
	Array.from({ length: count }, (_, index) => `Line ${index + 1}`).map((line) => (
		<p key={line}>{line}</p>
	))

/** An outer layout, so that the layout in it is content of its main landmark. */
const Page = ({ children }: { children: ReactNode }) => (
	<StackedLayout>
		<StackedLayoutBody>{children}</StackedLayoutBody>
	</StackedLayout>
)

/**
 * The box in which the content of a layout scrolls is a Tab stop while it
 * scrolls only inside the main landmark of another layout, so a keyboard can
 * scroll text that has no control in it. As the shell of the page, the box
 * takes the place of the document, so it is never a Tab stop. The keyboard
 * scrolls it from its main landmark and from each control in it. A box that
 * fits adds no Tab stop. An aside that scrolls on its own is a Tab stop.
 *
 * Rides the real browser for the layout that decides whether the box scrolls.
 */
describe('the scroll stops of the layouts (real browser)', () => {
	it('adds no Tab stop to a StackedLayoutBody that scrolls as the shell of the page', async () => {
		renderUI(
			<StackedLayout className="h-[200px]">
				<StackedLayoutBody>{lines(40)}</StackedLayoutBody>
			</StackedLayout>,
		)

		const body = screen.getByRole('main')

		await expect.poll(() => body.scrollHeight > body.clientHeight).toBe(true)

		await new Promise(requestAnimationFrame)

		expect(body).not.toHaveAttribute('tabindex')
	})

	it('makes a StackedLayoutBody that scrolls in another layout a Tab stop', async () => {
		const { container } = renderUI(
			<Page>
				<StackedLayout className="h-[200px]">
					<StackedLayoutBody>{lines(40)}</StackedLayoutBody>
				</StackedLayout>
			</Page>,
		)

		const body = container.querySelector('div[data-slot=body]')

		await expect.poll(() => body?.getAttribute('tabindex')).toBe('0')

		// The body is content of the outer main landmark, so it takes no role or name.
		expect(body).not.toHaveAttribute('role')

		expect(body).not.toHaveAttribute('aria-label')
	})

	it('adds no Tab stop to a StackedLayoutBody that fits in another layout', async () => {
		const { container } = renderUI(
			<Page>
				<StackedLayout className="h-[200px]">
					<StackedLayoutBody>{lines(1)}</StackedLayoutBody>
				</StackedLayout>
			</Page>,
		)

		// The hook decides on the first frame after the ref attaches.
		await new Promise(requestAnimationFrame)

		expect(container.querySelector('div[data-slot=body]')).not.toHaveAttribute('tabindex')
	})

	it('adds no Tab stop to the content column of a SidebarLayout that scrolls as the shell of the page', async () => {
		renderUI(
			<div className="h-[300px] @container-size">
				<SidebarLayout sidebar={<a href="/home">Home</a>}>
					<SidebarLayoutBody>{lines(60)}</SidebarLayoutBody>
				</SidebarLayout>
			</div>,
		)

		const scroller = screen.getByRole('main').parentElement

		await expect
			.poll(() => (scroller ? scroller.scrollHeight > scroller.clientHeight : false))
			.toBe(true)

		await new Promise(requestAnimationFrame)

		expect(scroller).not.toHaveAttribute('tabindex')
	})

	it('makes the content column of a SidebarLayout that scrolls in another layout a Tab stop', async () => {
		const { container } = renderUI(
			<Page>
				<div className="h-[300px] @container-size">
					<SidebarLayout sidebar={<a href="/home">Home</a>}>
						<SidebarLayoutBody>{lines(60)}</SidebarLayoutBody>
					</SidebarLayout>
				</div>
			</Page>,
		)

		const scroller = container.querySelector('[data-slot=sidebar-content]')?.parentElement

		await expect.poll(() => scroller?.getAttribute('tabindex')).toBe('0')

		// The column holds the content of the layout, so it takes no role of its own.
		expect(scroller).not.toHaveAttribute('role')
	})

	it('makes an aside that scrolls a Tab stop in the inline layout', async () => {
		const { container } = renderUI(
			<div className="h-[300px] @container-size overflow-auto">
				<SidebarLayout layout="inline" sidebar={<a href="/home">Home</a>} aside={lines(60)}>
					<SidebarLayoutBody>{lines(1)}</SidebarLayoutBody>
				</SidebarLayout>
			</div>,
		)

		const aside = container.querySelector('[data-slot=sidebar-aside]')

		await expect.poll(() => aside?.getAttribute('tabindex')).toBe('0')
	})
})
