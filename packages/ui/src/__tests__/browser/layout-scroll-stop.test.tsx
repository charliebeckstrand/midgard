import { describe, expect, it } from 'vitest'
import { SidebarLayout, SidebarLayoutBody } from '../../layouts/sidebar'
import { StackedLayout, StackedLayoutBody } from '../../layouts/stacked'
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
 * The box in which the content of a layout scrolls is a Tab stop while it
 * scrolls and holds no control, so a keyboard can scroll text that has no
 * control in it, also in Safari. While the box holds a control, the keyboard
 * scrolls it from that control, so the box adds no Tab stop, and a page shell
 * shows no ring around the whole page. A box that fits adds no Tab stop. An
 * aside that scrolls on its own is a Tab stop.
 *
 * Rides the real browser for the layout that decides whether the box scrolls.
 */
describe('the scroll stops of the layouts (real browser)', () => {
	it('makes a StackedLayoutBody that scrolls with no control a Tab stop, and keeps its main landmark', async () => {
		renderUI(
			<StackedLayout className="h-[200px]">
				<StackedLayoutBody>{lines(40)}</StackedLayoutBody>
			</StackedLayout>,
		)

		const body = screen.getByRole('main')

		await expect.poll(() => body.getAttribute('tabindex')).toBe('0')

		expect(body).not.toHaveAttribute('aria-label')
	})

	it('adds no Tab stop to a StackedLayoutBody that scrolls and holds a control', async () => {
		renderUI(
			<StackedLayout className="h-[200px]">
				<StackedLayoutBody>
					<button type="button">Control</button>
					{lines(40)}
				</StackedLayoutBody>
			</StackedLayout>,
		)

		const body = screen.getByRole('main')

		await expect.poll(() => body.scrollHeight > body.clientHeight).toBe(true)

		await frames()

		expect(body).not.toHaveAttribute('tabindex')
	})

	it('drops the Tab stop when a control comes into the body, and gives it back when the control turns off', async () => {
		const { rerender } = renderUI(
			<StackedLayout className="h-[200px]">
				<StackedLayoutBody>{lines(40)}</StackedLayoutBody>
			</StackedLayout>,
		)

		const body = screen.getByRole('main')

		await expect.poll(() => body.getAttribute('tabindex')).toBe('0')

		// The control is deep in the body, so a change of the direct children does not find it.
		rerender(
			<StackedLayout className="h-[200px]">
				<StackedLayoutBody>
					<div>
						{lines(40)}
						<div>
							<button type="button">More</button>
						</div>
					</div>
				</StackedLayoutBody>
			</StackedLayout>,
		)

		await expect.poll(() => body.getAttribute('tabindex')).toBeNull()

		rerender(
			<StackedLayout className="h-[200px]">
				<StackedLayoutBody>
					<div>
						{lines(40)}
						<div>
							<button type="button" disabled>
								More
							</button>
						</div>
					</div>
				</StackedLayoutBody>
			</StackedLayout>,
		)

		await expect.poll(() => body.getAttribute('tabindex')).toBe('0')
	})

	it('counts no hidden control', async () => {
		renderUI(
			<StackedLayout className="h-[200px]">
				<StackedLayoutBody>
					<div hidden>
						<button type="button">Hidden</button>
					</div>
					{lines(40)}
				</StackedLayoutBody>
			</StackedLayout>,
		)

		await expect.poll(() => screen.getByRole('main').getAttribute('tabindex')).toBe('0')
	})

	it('adds no Tab stop to a StackedLayoutBody that fits', async () => {
		renderUI(
			<StackedLayout className="h-[200px]">
				<StackedLayoutBody>{lines(1)}</StackedLayoutBody>
			</StackedLayout>,
		)

		await frames()

		expect(screen.getByRole('main')).not.toHaveAttribute('tabindex')
	})

	it('makes the content column of a SidebarLayout that scrolls with no control a Tab stop', async () => {
		renderUI(
			<div className="h-[300px] @container-size">
				<SidebarLayout sidebar={<a href="/home">Home</a>}>
					<SidebarLayoutBody>{lines(60)}</SidebarLayoutBody>
				</SidebarLayout>
			</div>,
		)

		const scroller = screen.getByRole('main').parentElement

		await expect.poll(() => scroller?.getAttribute('tabindex')).toBe('0')

		// The column holds the main landmark, so it takes no role of its own.
		expect(scroller).not.toHaveAttribute('role')
	})

	it('adds no Tab stop to the content column of a SidebarLayout that scrolls and holds a control', async () => {
		renderUI(
			<div className="h-[300px] @container-size">
				<SidebarLayout sidebar={<a href="/home">Home</a>}>
					<SidebarLayoutBody>
						<button type="button">Control</button>
						{lines(60)}
					</SidebarLayoutBody>
				</SidebarLayout>
			</div>,
		)

		const scroller = screen.getByRole('main').parentElement

		await expect
			.poll(() => (scroller ? scroller.scrollHeight > scroller.clientHeight : false))
			.toBe(true)

		await frames()

		expect(scroller).not.toHaveAttribute('tabindex')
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
