import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { LayoutBar } from '../../primitives/layout/layout-bar'
import { LayoutBarsScope } from '../../primitives/layout/layout-bars-scope'
import { LayoutOffcanvas, LayoutOffcanvasDrawer } from '../../primitives/layout/layout-offcanvas'
import { k } from '../../recipes/kata/sidebar-layout'
import { Flex } from '../../structure/flex'
import { hasContent } from '../../utilities/children'
import { createSlot } from '../../utilities/create-slot'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import { OFFCANVAS_LAYOUT } from '../../utilities/offcanvas-layout'
import type { Responsive } from '../../utilities/responsive'
import { withInitial } from '../../utilities/responsive'
import {
	SidebarLayoutAsideColumn,
	SidebarLayoutDrawerPanel,
	SidebarLayoutFloating,
	SidebarLayoutMain,
	SidebarLayoutMenuButton,
	SidebarLayoutPanel,
	SidebarLayoutRegion,
	SidebarLayoutScope,
	SidebarLayoutSkipLink,
} from './sidebar-scope'

const messages = defineMessages({
	navigationBar: {
		id: 'ui.sidebarLayout.navigationBar',
		defaultMessage: 'Navigation bar',
		description:
			'The name of the bar at the top of a narrow page that holds the button that opens the navigation.',
	},
})

/**
 * Props for {@link SidebarLayout}: the content of each region. The `children`
 * fill the body. The root `<div>` takes the rest.
 */
export type SidebarLayoutProps = ComponentProps<'div'> & {
	/** Content of the navbar in the drawer layout, after the menu button, such as the name of the app. */
	navbar?: ReactNode
	/** Content of the sidebar, usually a `<Sidebar>`. The panel, the drawer, and the floating sheet each hold a copy. */
	sidebar: ReactNode
	/**
	 * The actions in the navbar of the drawer layout and in the header of the
	 * inline layout. A gap that follows the nearest density scope separates them.
	 * In the inline layout, they show only while the layout has a `header`.
	 */
	actions?: ReactNode
	/**
	 * Content of the header, such as the title of the page. The layout renders
	 * the header (`data-slot="header"`) first in its content column, the main
	 * landmark, with the `actions` beside it in the inline layout. With
	 * `stickyHeader`, the header sticks to the top of the content in the inline
	 * layout.
	 */
	header?: ReactNode
	/**
	 * A panel on the end edge in the inline layout. It has the height of the
	 * viewport, it sticks to its top, and its content scrolls on its own, as the
	 * inline sidebar does. The content column narrows to give it room. While it
	 * scrolls, it is a Tab stop, so a keyboard can scroll content that has no
	 * control in it. In the drawer layout it does not show.
	 *
	 * The aside sits on the ground of the layout. Put its content in a
	 * {@link SidebarLayoutAside}, which has the surface of the content card.
	 * Muted text directly on the ground does not have the contrast of WCAG 1.4.3.
	 */
	aside?: ReactNode
	/**
	 * Content of the footer, such as the legal links of an app. The layout
	 * renders the footer (`data-slot="footer"`) last in its content column, after
	 * the body. The body grows into the free height of the column, so the footer
	 * sits at the bottom of a short page. The footer scrolls with the content.
	 */
	footer?: ReactNode
	/** Keeps the `header` at the top of the viewport in the inline layout. @defaultValue false */
	stickyHeader?: boolean
	/**
	 * Where the sidebar is: in a `drawer` that a navbar button opens, or
	 * `inline` beside the content. A per-breakpoint map sets the layout from
	 * each breakpoint, mobile-first. A single value sets it at each width.
	 * @defaultValue {@link OFFCANVAS_LAYOUT}
	 */
	layout?: Responsive<OffcanvasLayout>
	/**
	 * Fires when the navigation drawer opens or closes, whatever drove it. The
	 * drivers are the navbar button, Escape, a click on the backdrop, a
	 * swipe down on the drawer, a descendant calling `close`, or the viewport widening to the inline layout.
	 *
	 * Observation only, and the drawer alone. The inline sidebar does not open, and
	 * the hover peek of the offcanvas sidebar is a pointer affordance rather than a
	 * disclosure, so neither reports here.
	 */
	onOpenChange?: (open: boolean) => void
}

/**
 * App shell with a persistent sidebar: an inline panel (or a hover-revealed
 * floating `Sheet` when the sidebar is offcanvas), or a `Drawer`.
 * `layout` chooses between the two at each breakpoint: a drawer on a compact or
 * a medium viewport, and inline when expanded. The layout places each region
 * from its prop: `sidebar`, `navbar`, `actions`, `header`, `footer`, and
 * `aside`. The `children` fill the body, between the `header` and the
 * `footer` in the content column.
 *
 * The Sidebar setting of `AppearanceProvider` selects the inline sidebar:
 * `'locked'` shows the inline panel, and `'offcanvas'` shows the floating sheet.
 * The selection is a class on the root element, which the server writes from a
 * cookie, so the first paint shows the correct sidebar. ⌘B
 * (Ctrl+B on other platforms) toggles the setting. A held chord toggles it one
 * time, and a press in a form field does not toggle it. The panel, the aside,
 * the navbar, and the actions of the header each show in one layout only. When
 * one of them hides with the focus in it, the focus moves to the main landmark,
 * as a skip does, so the next Tab does not start at the top of the page. The
 * panel also hides when the setting changes to `offcanvas`. While it is
 * offcanvas, an "Open navigation" button is after the skip link in the tab order
 * and shows only while it has the focus. It opens the floating sheet as a modal
 * dialog, so a keyboard gets to the sidebar without ⌘B. When the layout
 * becomes inline with the drawer open, the focus moves to the first control of
 * the panel, or of the content while the sidebar is offcanvas.
 *
 * @remarks The layout is at least as tall as the viewport, and the page
 * scrolls at each width: the layout has no box that scrolls. The scroll
 * restoration of a router and of the browser thus applies, and a phone
 * collapses its toolbars while the page scrolls. In the drawer layout, the
 * navbar sticks to the top of the page. The navbar is a region named
 * "Navigation bar", which holds the menu button, `navbar`, and `actions`.
 * Inside the main landmark of another layout, the navbar is not a region. The
 * header scrolls with the content. In the inline layout, the panel and the
 * aside stick to the top, have the height of the viewport, and scroll on their
 * own. A scroll that reaches the end of the panel stops there, and the page
 * does not move. There, `stickyHeader` keeps the header at the top of the page.
 * An absolute element in the content column, the panel, or the aside that has
 * no positioned ancestor there takes that part as its containing block.
 * In print, the panel and the aside do not stick.
 *
 * The layout sets the top `scroll-padding` of the page to the height of the bar
 * that sticks: the navbar, or the header and its bottom margin while it sticks.
 * A scroll into view, a jump to an anchor, and the flight of a `Lightbox` photo
 * then keep clear of the bar. The header paints no fill in its 4 px bottom
 * margin, so the outset focus ring of an element below it shows.
 *
 * To show the layout inside another page, put it in a box that has a height
 * and scrolls (`overflow-y-auto`). Make the box a size container
 * (`@container-size`). The layout then fills the box, the box scrolls, and the
 * bars stick to the top of the box. The breakpoints of
 * `layout` follow the width of the viewport, not the width of the box. Thus a
 * narrow box on a wide screen still shows the inline panel. In a breakpoint
 * frame, such as an example of the docs, they follow the width of the frame.
 *
 * Its padding and the width of its inline panel follow the nearest density
 * scope. The floating sheet has the width of the panel at each step. The
 * peek of a pointer is non-modal, so it never steals focus or locks body
 * scroll, but `backdrop` still dims the page behind it. The sheet closes when
 * the layout at the viewport becomes the drawer. The drawer, the floating
 * sheet, and the region of the "Open navigation" button have the name
 * "Navigation".
 *
 * The panel, the drawer, and the floating sheet each hold a copy of `sidebar`.
 * While the panel does not show, its copy rests in a hidden `Activity`: it
 * stays in the DOM and keeps its state, but it runs no effects. Thus only the
 * copy that shows acts, and a store that the copies share stays in step. An
 * uncontrolled `Sidebar` keeps its `value` in such a store. The
 * `aside` rests in a hidden `Activity` in the drawer layout in the same way.
 *
 * The sidebar sits on the start edge of the reading direction. In a
 * right-to-left page, the panel, the floating sheet, and its hover strip are
 * on the right. The `aside` sits on the end edge.
 *
 * The content column is the main landmark (`data-slot="sidebar-content"`).
 * It holds the `header` with the title of the page, the body
 * (`data-slot="body"`) with the `children`, and the `footer`. A reader
 * that goes to the main landmark thus gets the title of the page first.
 *
 * A "Skip to content" link is first in the tab order, so a reader with a
 * keyboard gets past the navigation (WCAG 2.4.1). It is in the server HTML.
 * The link shows only while it has the focus, and it moves the focus to the
 * main landmark, which takes `tabindex="-1"` until it loses the focus. Inside
 * the main slot of another layout, the content column is a `<div>`, and the
 * layout renders no link, as the page has one.
 */
export function SidebarLayout({
	navbar,
	sidebar,
	aside,
	actions,
	header,
	footer,
	stickyHeader = false,
	layout: layoutProp = OFFCANVAS_LAYOUT,
	onOpenChange,
	className,
	children,
	...props
}: SidebarLayoutProps) {
	const slots = k({ layout: withInitial(layoutProp, 'drawer'), stickyHeader })

	return (
		<LayoutOffcanvas layout={layoutProp}>
			<SidebarLayoutScope {...props} className={cn(slots.base, className)}>
				<LayoutBarsScope stickyBars={stickyHeader}>
					{/* First in the tab order. */}
					<SidebarLayoutSkipLink />

					{/* The button, the hot zone, the floating sheet, and its buffer. */}
					<SidebarLayoutFloating>{sidebar}</SidebarLayoutFloating>

					{/* Inline sidebar when locked. It hides while offcanvas. */}
					<SidebarLayoutPanel>{sidebar}</SidebarLayoutPanel>

					{/* Drawer sidebar. The root holds the drawer and its trigger in the navbar. */}
					<LayoutOffcanvasDrawer onOpenChange={onOpenChange}>
						<SidebarLayoutDrawerPanel>{sidebar}</SidebarLayoutDrawerPanel>

						{/* Navbar of the drawer layout. A named section, so the menu button, the
					    navbar, and the actions are in a landmark. Inside the main landmark of
					    another layout, they are in that landmark, and the section is not a
					    region (`Landmark`). It sticks to the top of the page, so it joins the
					    sticky bars of the layout. */}
						<LayoutBar region={messages.navigationBar} className={slots.navbar}>
							<SidebarLayoutRegion layout="drawer">
								<Flex align="center">
									<SidebarLayoutMenuButton />
									{hasContent(navbar) && <div className="min-w-0 flex-1">{navbar}</div>}
									{hasContent(actions) && (
										<div className={cn(slots.actions, 'ms-auto')}>{actions}</div>
									)}
								</Flex>
							</SidebarLayoutRegion>
						</LayoutBar>
					</LayoutOffcanvasDrawer>

					{/* The content column. It holds the main landmark of the page, so the
				    header with the title of the page is in it, and the target of the skip
				    link. Inside the main slot of another layout, the content is a `<div>`
				    (`Landmark`). */}
					<div className={slots.content.wrapper}>
						<SidebarLayoutMain data-slot="sidebar-content" className={slots.content.base}>
							{/* The header joins the sticky bars of the layout, as it sticks in the
						    inline layout with `stickyHeader`. */}
							{hasContent(header) && (
								<LayoutBar data-slot="header" className={slots.header.base}>
									<div className="flex-1 min-w-0">{header}</div>
									{hasContent(actions) && (
										<SidebarLayoutRegion layout="inline" className={slots.header.actions}>
											{actions}
										</SidebarLayoutRegion>
									)}
								</LayoutBar>
							)}
							{/* The body grows into the free height of the content region, so the
						    footer sits at the bottom of a short page. */}
							<div data-slot="body" className={slots.body}>
								{children}
							</div>
							{hasContent(footer) && (
								<footer data-slot="footer" className={slots.footer}>
									{footer}
								</footer>
							)}
						</SidebarLayoutMain>
					</div>

					{/* Inline aside: on the end edge, after the content. */}
					{hasContent(aside) && (
						<SidebarLayoutAsideColumn data-slot="sidebar-aside" className={slots.aside.base}>
							{aside}
						</SidebarLayoutAsideColumn>
					)}
				</LayoutBarsScope>
			</SidebarLayoutScope>
		</LayoutOffcanvas>
	)
}

/** Props for {@link SidebarLayoutAside} (`<aside>` attributes). */
export type SidebarLayoutAsideProps = ComponentProps<'aside'>

/**
 * Card slot for the `aside` of {@link SidebarLayout} (`data-slot="aside"`).
 * It has the surface of the content card in the inline layout, with the same
 * gutter, and it sets `--surface-fill` in the same way. It fills the height of
 * the aside, and a taller card scrolls in the aside. It has no padding, so the
 * content sets its own. While it does not show, the aside takes no room.
 */
export const SidebarLayoutAside = createSlot('aside', 'aside', k().aside.card)
