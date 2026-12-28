import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { LayoutBar } from '../../primitives/layout/layout-bar'
import { LayoutBarsScope } from '../../primitives/layout/layout-bars-scope'
import { k } from '../../recipes/kata/stacked-layout'
import { hasContent } from '../../utilities/children'
import { StackedLayoutMain, StackedLayoutScope, StackedLayoutSkipLink } from './stacked-scope'

/**
 * Props for {@link StackedLayout}: the content of each region. The `children`
 * fill the body. The root `<div>` takes the rest.
 */
export type StackedLayoutProps = ComponentProps<'div'> & {
	/**
	 * Content of the header, such as the bar with the name of the app. The
	 * layout renders the header (`data-slot="header"`) first, with a fixed
	 * height, above the body. With `stickyHeader`, it sticks to the top.
	 */
	header?: ReactNode
	/**
	 * Keeps the `header` at the top of the viewport while the page scrolls. The
	 * header then paints the ground of the page, which it reads from
	 * `--surface-fill`. A scroll into view keeps clear of the header.
	 * @defaultValue false
	 */
	stickyHeader?: boolean
	/**
	 * Content of the footer. The layout renders the footer (`data-slot="footer"`)
	 * last, with a fixed height, under the body.
	 */
	footer?: ReactNode
}

/**
 * Vertically stacked page layout: a min-height-collapsing {@link Stack} column
 * with a `header`, a body, and a `footer`. The `children` fill the body. The
 * header and the footer keep a fixed height, and the body takes the remaining
 * height. The regions have no gap between them, so the body meets
 * the header and the footer. Put the space around the content in the content.
 *
 * The body (`data-slot="body"`) is the main landmark. The page scrolls: the
 * layout has no box that scrolls. The header scrolls with the page, unless
 * `stickyHeader` keeps it at the top. Under a `min-h-*` parent, such as
 * `min-h-dvh` for the shell of a page, the body grows, so the footer sits at
 * the bottom of a short page. The body is a flex column, so a child with
 * `grow` fills the free height, such as a column that keeps a footer of the
 * content at the bottom. Under a parent that bounds the height of the
 * layout, the body takes the remaining height, and its content gives itself a
 * box that scrolls where it needs one. The body is the containing block of an
 * absolute element in it that has no other positioned ancestor. Inside the main
 * landmark of another layout, the body renders a `<div>`, so the page keeps one
 * main landmark.
 *
 * With a `header`, a "Skip to content" link is first in the tab order, so a
 * reader with a keyboard gets past the header (WCAG 2.4.1). It is in the
 * server HTML. The link shows only while it has the focus, and it moves the
 * focus to the main landmark, which takes `tabindex="-1"` until it loses the
 * focus. Inside the main landmark of another layout, the layout renders no
 * link, as the page has one.
 */
export function StackedLayout({
	header,
	stickyHeader = false,
	footer,
	className,
	children,
	...props
}: StackedLayoutProps) {
	const slots = k({ stickyHeader })

	const hasHeader = hasContent(header)

	return (
		<StackedLayoutScope data-slot="stacked-layout" {...props} className={cn('min-h-0', className)}>
			{/* The skip link gets past the header. With no header, the main landmark
			    is first, and the link has nothing to skip. */}
			{hasHeader && <StackedLayoutSkipLink />}
			{hasHeader && (
				<LayoutBarsScope stickyBars={stickyHeader}>
					<LayoutBar data-slot="header" className={slots.header}>
						{header}
					</LayoutBar>
				</LayoutBarsScope>
			)}
			<StackedLayoutMain data-slot="body" className={slots.body}>
				{children}
			</StackedLayoutMain>
			{hasContent(footer) && (
				<footer data-slot="footer" className={slots.footer}>
					{footer}
				</footer>
			)}
		</StackedLayoutScope>
	)
}
