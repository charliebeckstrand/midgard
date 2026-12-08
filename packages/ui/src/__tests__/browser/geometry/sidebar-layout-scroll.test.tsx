import type { ReactNode } from 'react'
import { createRef } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { SidebarLayout } from '../../../layouts'
import { frames, getSlot, present, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { renderFloatingSidebar } from '../helpers/floating-sidebar'

/**
 * The scroll model of the sidebar layout.
 *
 * The layout has the height of the viewport, and its content column scrolls at
 * each width. The document does not scroll. iOS draws the scroll bar along the
 * full height of the scroller, so the navbar is outside the scroller, and the
 * bar starts below the navbar.
 *
 * Below `lg`, the navbar is above the scroller, and the header scrolls with the
 * content. From `lg` up, the desktop panel has the height of the layout and
 * scrolls on its own, and `stickyHeader` keeps the header at the top of the
 * scroller.
 *
 * Rides the real browser because jsdom loads no stylesheet and lays nothing out.
 */

function renderTallLayout(sidebar: ReactNode = <nav>Links</nav>) {
	const { container, unmount } = renderUI(
		<SidebarLayout stickyHeader sidebar={sidebar} header="Title">
			<div className="h-[3000px]">Content</div>
		</SidebarLayout>,
	)

	const layout = present(container.firstElementChild, 'layout') as HTMLElement

	const header = getSlot(layout, 'header')

	const content = present(header.parentElement, 'content region')

	// The content column of the layout scrolls, and it holds the content region.
	const scroller = present(content.parentElement, 'scroller')

	// The bar is the section that holds the menu button.
	const navbar = present(
		screen
			.getByRole('button', { name: 'Open navigation', hidden: true })
			.closest<HTMLElement>('section'),
		'navbar',
	)

	// The inline desktop panel holds the sidebar. The closed drawer renders no copy.
	const panel = present(screen.getByText('Links').parentElement, 'desktop panel')

	return { layout, header, content, scroller, navbar, panel, unmount }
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

/** The height that a sticky header covers: its border box and its bottom margin. */
function headerCover(header: HTMLElement): number {
	return (
		header.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(header).marginBottom)
	)
}

/** Whether the document scrolls. The layout scrolls in its content column, so it must not. */
function documentScrolls(): boolean {
	const root = document.documentElement

	return root.scrollHeight > root.clientHeight
}

describe('sidebar layout below lg (real browser)', () => {
	beforeAll(() => page.viewport(390, 664))

	it('scrolls the content column, not the page', async () => {
		const { layout, scroller } = renderTallLayout()

		await frames()

		expect(documentScrolls()).toBe(false)

		expect(layout.getBoundingClientRect().height).toBeNear(window.innerHeight, HALF_PIXEL)

		expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)
	})

	it('starts the scroller below the navbar, and scrolls the header away', async () => {
		const { header, navbar, scroller } = renderTallLayout()

		await frames()

		const bar = navbar.getBoundingClientRect()

		expect(bar.top).toBeNear(0, HALF_PIXEL)

		expect(bar.height).toBeGreaterThan(0)

		expect(scroller.getBoundingClientRect().top).toBeNear(bar.bottom, HALF_PIXEL)

		scroller.scrollTo(0, 800)

		await frames()

		expect(scroller.scrollTop).toBe(800)

		expect(navbar.getBoundingClientRect().top).toBeNear(0, HALF_PIXEL)

		expect(getComputedStyle(header).position).toBe('static')

		expect(header.getBoundingClientRect().bottom).toBeLessThan(bar.bottom)
	})

	it('names no scroll padding, as no bar covers the scroller', async () => {
		const { scroller } = renderTallLayout()

		await frames()

		expect(scroller.style.scrollPaddingTop).toBe('')

		expect(document.documentElement.style.scrollPaddingTop).toBe('')
	})
})

describe('sidebar layout from lg up (real browser)', () => {
	beforeAll(() => page.viewport(1100, 800))

	it('scrolls the content column, not the page', async () => {
		const { layout, scroller } = renderTallLayout()

		await frames()

		expect(getComputedStyle(layout).position).toBe('relative')

		expect(documentScrolls()).toBe(false)

		expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight)
	})

	it('moves Tab from the end of the sidebar to the content, and not to the scroller', async () => {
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

	it('keeps the panel and the sticky header at the top while the content scrolls', async () => {
		const { header, panel, scroller } = renderTallLayout()

		await frames()

		scroller.scrollTo(0, 800)

		await frames()

		expect(scroller.scrollTop).toBe(800)

		const box = panel.getBoundingClientRect()

		expect(box.top).toBeNear(0, HALF_PIXEL)

		expect(box.height).toBeNear(window.innerHeight, HALF_PIXEL)

		// The navbar is hidden, and the scroller has no top padding, so the sticky
		// header sits flush at the top of the page.
		expect(header.getBoundingClientRect().top).toBeNear(0, HALF_PIXEL)
	})

	it('keeps the gap below the card at the end of the scroll', async () => {
		const { content, scroller } = renderTallLayout()

		await frames()

		scroller.scrollTo(0, scroller.scrollHeight)

		await frames()

		const gap = scroller.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom

		expect(gap).toBeNear(Number.parseFloat(getComputedStyle(content).marginBottom), HALF_PIXEL)

		expect(gap).toBeGreaterThan(0)
	})

	it('scrolls a long sidebar in its own panel, and not the content', async () => {
		const { panel, scroller } = renderTallLayout(<nav className="h-[2000px]">Links</nav>)

		await frames()

		expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight)

		panel.scrollTo(0, 500)

		await frames()

		expect(panel.scrollTop).toBe(500)

		expect(scroller.scrollTop).toBe(0)
	})

	it('stops a wheel scroll at the end of the panel, and does not scroll the content', async () => {
		const { panel, scroller } = renderTallLayout(<nav className="h-[2000px]">Links</nav>)

		await frames()

		const end = panel.scrollHeight - panel.clientHeight

		panel.scrollTo(0, end)

		await frames()

		await userEvent.wheel(panel, { delta: { y: 400 } })

		await frames()

		expect(panel.scrollTop).toBeNear(end, HALF_PIXEL)

		expect(scroller.scrollTop).toBe(0)
	})

	// WebKit gives a sticky element an ancestor clipping layer when a box between
	// it and its scroller clips, and the header then stutters on iOS (WebKit bug
	// 247130). The scroller is the one box that clips.
	it('keeps the scroller the one clipping ancestor of the sticky header', async () => {
		const { header } = renderTallLayout()

		await frames()

		expect(clippingAncestors(header)).toEqual(['div auto auto'])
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

		const content = present(screen.getByText('Content').closest('main'), 'content region')

		present(content.parentElement, 'scroller').scrollTo(0, 800)

		await frames()

		expect(document.elementFromPoint(2, window.innerHeight / 2)).toBe(strip)
	})
})

describe('sidebar layout scroll padding from lg up (real browser)', () => {
	beforeAll(() => page.viewport(1100, 800))

	it('names the height of the sticky header and its bottom margin on the scroller, and clears it on unmount', async () => {
		const { header, scroller, unmount } = renderTallLayout()

		await frames()

		expect(document.documentElement.style.scrollPaddingTop).toBe('')

		expect(Number.parseFloat(scroller.style.scrollPaddingTop)).toBeNear(
			headerCover(header),
			HALF_PIXEL,
		)

		unmount()

		expect(scroller.style.scrollPaddingTop).toBe('')
	})

	it('gives the scroller to scrollRef', async () => {
		const scrollRef = createRef<HTMLDivElement>()

		renderUI(
			<SidebarLayout scrollRef={scrollRef} sidebar={<nav>Links</nav>}>
				<div className="h-[3000px]">Content</div>
			</SidebarLayout>,
		)

		await frames()

		const content = present(screen.getByText('Content').closest('main'), 'content region')

		expect(scrollRef.current).toBe(content.parentElement)

		expect(getComputedStyle(present(scrollRef.current, 'scroller')).overflowY).toBe('auto')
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

		const root = present(screen.getByText('Content').closest('main')?.parentElement, 'scroller')

		expect(root.style.scrollPaddingTop).toBe('')

		rerender(<Layout stickyHeader />)

		await frames()

		const header = getSlot(document.body, 'header')

		expect(Number.parseFloat(root.style.scrollPaddingTop)).toBeNear(headerCover(header), HALF_PIXEL)

		rerender(<Layout stickyHeader={false} />)

		await frames()

		expect(root.style.scrollPaddingTop).toBe('')
	})
})

describe('sidebar layout in a size container (real browser)', () => {
	beforeAll(() => page.viewport(1100, 800))

	/** A box that scrolls, as a demo frame does, around the layout. */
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

		const header = getSlot(box, 'header')

		return {
			box,
			layout: present(box.firstElementChild, 'layout'),
			header,
			scroller: present(header.parentElement?.parentElement, 'scroller'),
			panel: present(screen.getAllByText('Links')[0]?.parentElement, 'desktop panel'),
		}
	}

	it('puts the scroll padding on its scroller, not on the box or the page', async () => {
		const { box, header, scroller } = renderInBox('Short')

		await frames()

		expect(document.documentElement.style.scrollPaddingTop).toBe('')

		expect(box.style.scrollPaddingTop).toBe('')

		expect(Number.parseFloat(scroller.style.scrollPaddingTop)).toBeNear(
			headerCover(header),
			HALF_PIXEL,
		)
	})

	it('fills the box, and not the viewport, when the content is short', async () => {
		const { box, layout, panel } = renderInBox('Short')

		await frames()

		expect(layout).toMatchBox(box)

		expect(panel.getBoundingClientRect().height).toBeNear(400, HALF_PIXEL)
	})

	it('scrolls in the box, and keeps the panel and the header at the top of the box', async () => {
		const { box, header, panel, scroller } = renderInBox(<div className="h-[3000px]">Content</div>)

		await frames()

		expect(documentScrolls()).toBe(false)

		expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight)

		scroller.scrollTo(0, 800)

		await frames()

		const top = box.getBoundingClientRect().top

		expect(panel.getBoundingClientRect().top).toBeNear(top, HALF_PIXEL)

		expect(panel.getBoundingClientRect().height).toBeNear(400, HALF_PIXEL)

		expect(header.getBoundingClientRect().top).toBeNear(top, HALF_PIXEL)
	})

	it('scrolls a positioned element of the content in its scroller, so the box does not scroll', async () => {
		// An `sr-only` text is `position: absolute`, and here it has no positioned
		// ancestor in the content. Below the fold, it must not make the box taller.
		const { box, scroller } = renderInBox(
			<>
				<div className="h-[3000px]">Content</div>
				<span className="sr-only">Hidden</span>
			</>,
		)

		await frames()

		expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight)

		expect(scroller).toContainElement(screen.getByText('Hidden'))

		expect(scroller.scrollHeight).toBeGreaterThan(3000)
	})

	// The panel and the aside scroll on their own. Each is the containing block
	// of an absolute element in it that has no other positioned ancestor.
	it.each(['sidebar', 'aside'] as const)(
		'scrolls a positioned element of the %s in its own column, so the box does not scroll',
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
