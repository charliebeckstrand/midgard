import type { ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { SidebarLayout } from '../../../layouts'
import { frames, getSlot, present, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { renderFloatingSidebar } from '../helpers/floating-sidebar'

/**
 * The scroll model of the sidebar layout.
 *
 * The layout is at least as tall as the viewport, and the page scrolls at each
 * width. The layout has no box that scrolls the content.
 *
 * Below `lg`, the navbar sticks to the top of the page, and the header scrolls
 * with the content. From `lg` up, the desktop panel sticks to the top, has the
 * height of the viewport, and scrolls on its own, and `stickyHeader` keeps the
 * header at the top of the page.
 *
 * Rides the real browser because jsdom loads no stylesheet and lays nothing out.
 */

afterEach(() => window.scrollTo(0, 0))

function renderTallLayout(sidebar: ReactNode = <nav>Links</nav>) {
	const { container, unmount } = renderUI(
		<SidebarLayout stickyHeader sidebar={sidebar} header="Title">
			<div className="h-[3000px]">Content</div>
		</SidebarLayout>,
	)

	const layout = present(container.firstElementChild, 'layout') as HTMLElement

	const header = getSlot(layout, 'header')

	const content = present(header.parentElement, 'content region')

	// The bar is the section that holds the menu button.
	const navbar = present(
		screen
			.getByRole('button', { name: 'Open navigation', hidden: true })
			.closest<HTMLElement>('section'),
		'navbar',
	)

	// The inline desktop panel holds the sidebar. The closed drawer renders no copy.
	const panel = present(screen.getByText('Links').parentElement, 'desktop panel')

	return { layout, header, content, navbar, panel, unmount }
}

/** The ancestors of `node` that clip or scroll on an axis, from the parent up. */
function clippingAncestors(node: HTMLElement): string[] {
	const clipping: string[] = []

	for (let ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
		const { overflowX, overflowY } = getComputedStyle(ancestor)

		if (overflowX !== 'visible' || overflowY !== 'visible') {
			clipping.push(`${ancestor.tagName.toLowerCase()} ${overflowX} ${overflowY}`)
		}
	}

	return clipping
}

/** The height that a sticky bar covers: its border box and its bottom margin. */
function barCover(bar: HTMLElement): number {
	return bar.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(bar).marginBottom)
}

/** The top scroll padding of the page. */
function pagePadding(): string {
	return document.documentElement.style.scrollPaddingTop
}

describe('sidebar layout below lg (real browser)', () => {
	beforeAll(() => page.viewport(390, 664))

	it('scrolls the page', async () => {
		const { layout } = renderTallLayout()

		await frames()

		expect(document.documentElement.scrollHeight).toBeGreaterThan(3000)

		expect(layout.getBoundingClientRect().height).toBeGreaterThan(3000)
	})

	it('sticks the navbar to the top of the page, and scrolls the header away', async () => {
		const { header, navbar } = renderTallLayout()

		await frames()

		const bar = navbar.getBoundingClientRect()

		expect(bar.top).toBeNear(0, HALF_PIXEL)

		expect(bar.height).toBeGreaterThan(0)

		window.scrollTo(0, 800)

		await frames()

		expect(window.scrollY).toBe(800)

		expect(navbar.getBoundingClientRect().top).toBeNear(0, HALF_PIXEL)

		expect(getComputedStyle(header).position).toBe('static')

		expect(header.getBoundingClientRect().bottom).toBeLessThan(bar.bottom)
	})

	it('names the height of the navbar as the scroll padding of the page', async () => {
		const { navbar, unmount } = renderTallLayout()

		await frames()

		expect(Number.parseFloat(pagePadding())).toBeNear(barCover(navbar), HALF_PIXEL)

		unmount()

		expect(pagePadding()).toBe('')
	})
})

describe('sidebar layout from lg up (real browser)', () => {
	beforeAll(() => page.viewport(1100, 800))

	it('scrolls the page, and has no box that clips around the content', async () => {
		const { layout, content } = renderTallLayout()

		await frames()

		expect(getComputedStyle(layout).position).toBe('relative')

		expect(document.documentElement.scrollHeight).toBeGreaterThan(3000)

		expect(clippingAncestors(content)).toEqual([])
	})

	it('moves Tab from the end of the sidebar to the content', async () => {
		const { unmount } = renderUI(
			<SidebarLayout sidebar={<a href="#last">Last link</a>} header="Title">
				<div className="h-[3000px]">
					<button type="button">First control</button>
				</div>
			</SidebarLayout>,
		)

		await frames()

		screen.getByRole('link', { name: 'Last link' }).focus()

		await userEvent.tab()

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'First control' }))

		unmount()
	})

	it('keeps the panel and the sticky header at the top while the page scrolls', async () => {
		const { header, panel } = renderTallLayout()

		await frames()

		window.scrollTo(0, 800)

		await frames()

		expect(window.scrollY).toBe(800)

		const box = panel.getBoundingClientRect()

		expect(box.top).toBeNear(0, HALF_PIXEL)

		expect(box.height).toBeNear(window.innerHeight, HALF_PIXEL)

		// The navbar is hidden, so the sticky header sits flush at the top of the page.
		expect(header.getBoundingClientRect().top).toBeNear(0, HALF_PIXEL)
	})

	it('keeps the gap below the card at the end of the scroll', async () => {
		const { layout, content } = renderTallLayout()

		await frames()

		window.scrollTo(0, document.documentElement.scrollHeight)

		await frames()

		const gap = layout.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom

		expect(gap).toBeNear(Number.parseFloat(getComputedStyle(content).marginBottom), HALF_PIXEL)

		expect(gap).toBeGreaterThan(0)
	})

	it('scrolls a long sidebar in its own panel, and not the page', async () => {
		const { panel } = renderTallLayout(<nav className="h-[2000px]">Links</nav>)

		await frames()

		expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight)

		panel.scrollTo(0, 500)

		await frames()

		expect(panel.scrollTop).toBe(500)

		expect(window.scrollY).toBe(0)
	})

	it('stops a wheel scroll at the end of the panel, and does not scroll the page', async () => {
		const { panel } = renderTallLayout(<nav className="h-[2000px]">Links</nav>)

		await frames()

		const end = panel.scrollHeight - panel.clientHeight

		panel.scrollTo(0, end)

		await frames()

		await userEvent.wheel(panel, { delta: { y: 400 } })

		await frames()

		expect(panel.scrollTop).toBeNear(end, HALF_PIXEL)

		expect(window.scrollY).toBe(0)
	})

	// WebKit gives a sticky element an ancestor clipping layer when a box between
	// it and its scroller clips, and the header then stutters on iOS (WebKit bug
	// 247130). The page is the scroller, so no box clips.
	it('keeps the sticky header free of clipping ancestors', async () => {
		const { header } = renderTallLayout()

		await frames()

		expect(clippingAncestors(header)).toEqual([])
	})

	it('sticks its own header, and not the header of a nested layout', async () => {
		renderUI(
			<SidebarLayout stickyHeader sidebar={<nav>Links</nav>} header="Outer">
				<div className="h-96 overflow-auto">
					<SidebarLayout sidebar={<nav>Nested links</nav>} header="Inner" />
				</div>
			</SidebarLayout>,
		)

		await frames()

		const header = (text: string) =>
			present(screen.getByText(text).closest<HTMLElement>('[data-slot="header"]'), text)

		expect(getComputedStyle(header('Outer')).position).toBe('sticky')

		expect(getComputedStyle(header('Inner')).position).toBe('static')
	})

	it('fills the viewport when the content is short', async () => {
		const { container } = renderUI(<SidebarLayout sidebar={<nav>Links</nav>}>Short</SidebarLayout>)

		await frames()

		const layout = present(container.firstElementChild, 'layout')

		expect(layout.getBoundingClientRect().height).toBeNear(window.innerHeight, HALF_PIXEL)
	})

	it('fills the width of a parent that is a flex row', async () => {
		const { container } = renderUI(
			<div className="flex justify-center">
				<SidebarLayout sidebar={<nav>Links</nav>}>Short</SidebarLayout>
			</div>,
		)

		await frames()

		const row = present(container.firstElementChild, 'flex row')

		expect(present(row.firstElementChild, 'layout')).toMatchBox(row)
	})

	it('keeps the hover strip of the floating sidebar on the start edge after a scroll', async () => {
		const { strip } = await renderFloatingSidebar(
			<SidebarLayout sidebar={<nav>Links</nav>}>
				<div className="h-[3000px]">Content</div>
			</SidebarLayout>,
		)

		window.scrollTo(0, 800)

		await frames()

		expect(document.elementFromPoint(2, window.innerHeight / 2)).toBe(strip)
	})
})

describe('sidebar layout scroll padding from lg up (real browser)', () => {
	beforeAll(() => page.viewport(1100, 800))

	it('names the height of the sticky header and its bottom margin on the page, and clears it on unmount', async () => {
		const { header, unmount } = renderTallLayout()

		await frames()

		expect(Number.parseFloat(pagePadding())).toBeNear(barCover(header), HALF_PIXEL)

		unmount()

		expect(pagePadding()).toBe('')
	})

	it('keeps the scroll padding of the consumer while no bar sticks', async () => {
		document.documentElement.style.scrollPaddingTop = '64px'

		onTestFinished(() => {
			document.documentElement.style.scrollPaddingTop = ''
		})

		const { unmount } = renderUI(
			<SidebarLayout sidebar={<nav>Links</nav>} header="Title">
				<div className="h-[3000px]">Content</div>
			</SidebarLayout>,
		)

		await frames()

		expect(pagePadding()).toBe('64px')

		unmount()

		expect(pagePadding()).toBe('64px')
	})

	// The header keeps its size when it starts or stops to stick, so no resize
	// tells the layout about the change.
	it('follows a change of stickyHeader', async () => {
		function Layout({ stickyHeader }: { stickyHeader: boolean }) {
			return (
				<SidebarLayout stickyHeader={stickyHeader} sidebar={<nav>Links</nav>} header="Title">
					<div className="h-[3000px]">Content</div>
				</SidebarLayout>
			)
		}

		const { rerender } = renderUI(<Layout stickyHeader={false} />)

		await frames()

		expect(pagePadding()).toBe('')

		expect(getSlot(document.body, 'header')).not.toHaveAttribute('data-sticky-bar')

		rerender(<Layout stickyHeader />)

		await frames()

		const header = getSlot(document.body, 'header')

		expect(Number.parseFloat(pagePadding())).toBeNear(barCover(header), HALF_PIXEL)

		expect(header).toHaveAttribute('data-sticky-bar')

		rerender(<Layout stickyHeader={false} />)

		await frames()

		expect(pagePadding()).toBe('')
	})

	it('keeps the cover of the tallest header of two layouts, and the other when one unmounts', async () => {
		const layout = (name: string, header: ReactNode) => (
			<SidebarLayout key={name} stickyHeader sidebar={<nav>Links</nav>} header={header}>
				<div className="h-[1500px]">Content</div>
			</SidebarLayout>
		)

		const tall = layout('tall', <div className="h-24">Tall</div>)

		const short = layout('short', 'Short')

		const { rerender } = renderUI(<>{[tall, short]}</>)

		await frames()

		const cover = (text: string) =>
			barCover(present(screen.getByText(text).closest<HTMLElement>('[data-slot="header"]'), text))

		expect(cover('Tall')).toBeGreaterThan(cover('Short'))

		expect(Number.parseFloat(pagePadding())).toBeNear(cover('Tall'), HALF_PIXEL)

		rerender(<>{[short]}</>)

		await frames()

		expect(Number.parseFloat(pagePadding())).toBeNear(cover('Short'), HALF_PIXEL)

		rerender(null)

		expect(pagePadding()).toBe('')
	})
})

describe('sidebar layout in a box that scrolls (real browser)', () => {
	beforeAll(() => page.viewport(1100, 800))

	/** A size container that scrolls, as a demo frame does, around the layout. */
	function renderInBox(
		children: ReactNode,
		{ sidebar = <nav>Links</nav>, aside }: { sidebar?: ReactNode; aside?: ReactNode } = {},
	) {
		const { container } = renderUI(
			<div className="@container-size h-[400px] overflow-auto">
				<SidebarLayout stickyHeader sidebar={sidebar} aside={aside} header="Title">
					{children}
				</SidebarLayout>
			</div>,
		)

		const box = present(container.firstElementChild, 'box')

		return {
			box,
			layout: present(box.firstElementChild, 'layout'),
			header: getSlot(box, 'header'),
			panel: present(screen.getAllByText('Links')[0]?.parentElement, 'desktop panel'),
		}
	}

	it('puts the scroll padding on the box, not on the page', async () => {
		const { box, header } = renderInBox('Short')

		await frames()

		expect(pagePadding()).toBe('')

		expect(Number.parseFloat(box.style.scrollPaddingTop)).toBeNear(barCover(header), HALF_PIXEL)
	})

	it('fills the box, and not the viewport, when the content is short', async () => {
		const { box, layout, panel } = renderInBox('Short')

		await frames()

		expect(layout).toMatchBox(box)

		expect(panel.getBoundingClientRect().height).toBeNear(400, HALF_PIXEL)
	})

	it('scrolls the box, and keeps the panel and the header at the top of the box', async () => {
		const { box, header, panel } = renderInBox(<div className="h-[3000px]">Content</div>)

		await frames()

		box.scrollTo(0, 800)

		await frames()

		expect(box.scrollTop).toBe(800)

		const top = box.getBoundingClientRect().top

		expect(panel.getBoundingClientRect().top).toBeNear(top, HALF_PIXEL)

		expect(panel.getBoundingClientRect().height).toBeNear(400, HALF_PIXEL)

		expect(header.getBoundingClientRect().top).toBeNear(top, HALF_PIXEL)
	})

	// The panel and the aside scroll on their own. Each is the containing block
	// of an absolute element in it that has no other positioned ancestor.
	it.each(['sidebar', 'aside'] as const)(
		'keeps a positioned element of the %s in its own column, so the box does not grow',
		async (part) => {
			const tall = (
				<div>
					<div className="h-[3000px]">Links</div>
					<span className="sr-only">Hidden</span>
				</div>
			)

			const { box } = renderInBox('Short', { [part]: tall })

			await frames()

			const hidden = screen.getByText('Hidden')

			// The nearest ancestor of the text that scrolls is its column.
			let column = present(hidden.parentElement, 'column')

			while (getComputedStyle(column).overflowY !== 'auto') {
				column = present(column.parentElement, 'column')
			}

			expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight)

			expect(hidden.offsetParent).toBe(column)
		},
	)
})
