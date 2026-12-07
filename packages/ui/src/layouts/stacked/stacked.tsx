import type { ComponentProps, ReactNode, Ref } from 'react'
import { cn } from '../../core/cn'
import { LayoutScroller } from '../../primitives/layout/layout-scroller'
import { k } from '../../recipes/kata/stacked-layout'
import { Stack } from '../../structure/stack'
import { hasContent } from '../../utilities/children'

/**
 * Props for {@link StackedLayout}: the content of each region. The `children`
 * fill the body. The root `<div>` takes the rest.
 */
export type StackedLayoutProps = ComponentProps<'div'> & {
	/**
	 * Content of the header, such as the bar with the name of the app. The
	 * layout renders the header (`data-slot="header"`) first, with a fixed
	 * height, above the body.
	 */
	header?: ReactNode
	/**
	 * Content of the footer. The layout renders the footer (`data-slot="footer"`)
	 * last, with a fixed height, under the body. It does not scroll with the body.
	 */
	footer?: ReactNode
	/**
	 * The ref of the body: the box that scrolls. Give it to code that reads or
	 * sets the scroll of the content, such as a scroll restoration.
	 */
	scrollRef?: Ref<HTMLElement>
}

const slots = k()

/**
 * Vertically stacked page layout: a min-height-collapsing {@link Stack} column
 * with a `header`, a body, and a `footer`. The `children` fill the body. The
 * header and the footer keep a fixed height, and the body takes the remaining
 * height. The regions have no gap between them, so a body that scrolls meets
 * the header and the footer. Put the space around the content in the content.
 *
 * The body (`data-slot="body"`) is the main landmark, and the box that
 * scrolls. It scrolls only when a parent bounds the height of the layout (for
 * example `h-dvh`, or a flex parent with a bounded height). Under a `min-h-*`
 * parent, the page scrolls. The body is the containing block of an absolute
 * element in it that has no other positioned ancestor. Thus the body clips it
 * and scrolls it, and it does not make the page taller. In print, the body does
 * not scroll, so it prints whole. Inside the
 * main landmark of another layout, the body renders a `<div>`, so the page
 * keeps one main landmark.
 *
 * While the body scrolls and holds no control, it is a tab stop, so a keyboard
 * can scroll content that has no control in it. While it holds a control, the
 * keyboard scrolls it from that control, so the body adds no tab stop. A page
 * shell thus shows no ring around the whole body.
 *
 * @remarks For the shell of a page, give the layout the height of the viewport
 * (`h-dvh print:h-auto`). The body is then the box that scrolls, and the
 * document is never taller than the screen. Chrome on iOS collapses its
 * toolbars only on a page that is taller than the screen, and on a load of
 * such a page it draws the old page under the toolbar for a frame. In this
 * mode, the toolbars of a phone stay at their full size.
 *
 * For a set of views under one header, give each view a `StackedLayout` with
 * `h-full`. Each view then has a body of its own that scrolls.
 */
export function StackedLayout({
	header,
	footer,
	scrollRef,
	className,
	children,
	...props
}: StackedLayoutProps) {
	return (
		<Stack data-slot="stacked-layout" {...props} className={cn('min-h-0', className)}>
			{hasContent(header) && (
				<header data-slot="header" className={slots.header}>
					{header}
				</header>
			)}
			<LayoutScroller data-slot="body" ref={scrollRef} className={slots.body}>
				{children}
			</LayoutScroller>
			{hasContent(footer) && (
				<footer data-slot="footer" className={slots.footer}>
					{footer}
				</footer>
			)}
		</Stack>
	)
}
