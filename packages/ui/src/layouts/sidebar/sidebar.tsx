import type { ComponentProps, ReactNode, Ref } from 'react'
import { cn } from '../../core/cn'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { Landmark } from '../../primitives/landmark/landmark'
import { LayoutBar } from '../../primitives/layout/layout-bar'
import { LayoutOffcanvas, LayoutOffcanvasDrawer } from '../../primitives/layout/layout-offcanvas'
import { LayoutScroller } from '../../primitives/layout/layout-scroller'
import { k } from '../../recipes/kata/sidebar-layout'
import { Flex } from '../../structure/flex'
import { hasContent } from '../../utilities/children'
import { createSlot } from '../../utilities/create-slot'
import { OFFCANVAS_LAYOUT, type OffcanvasLayout } from '../../utilities/offcanvas-layout'
import { type Responsive, withInitial } from '../../utilities/responsive'
import {
	SidebarLayoutAsideColumn,
	SidebarLayoutDrawerPanel,
	SidebarLayoutFloating,
	SidebarLayoutHeaderActions,
	SidebarLayoutMain,
	SidebarLayoutMenuButton,
	SidebarLayoutPanel,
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
 * Props for {@link SidebarLayout}: the sidebar content and the slots beside it.
 * The root `<div>` takes the rest.
 */
export type SidebarLayoutProps = ComponentProps<'div'> & {
	/** Content of the navbar in the drawer layout, after the menu button, such as the name of the app. */
	navbar?: ReactNode
	/** Content of the sidebar, usually a `<Sidebar>`. The panel, the drawer, and the floating sheet each hold a copy. */
	sidebar: ReactNode
	/**
	 * The actions in the navbar of the drawer layout and in the header of the
	 * inline layout. A gap that follows the nearest density scope separates them.
	 */
	actions?: ReactNode
	/**
	 * A panel on the end edge in the inline layout. It has the height of the
	 * layout, and its content scrolls on its own, as the inline
	 * sidebar does. The content column narrows to give it room. While it
	 * scrolls, it is a Tab stop, so a keyboard can scroll content that has no
	 * control in it. In the drawer layout it does not show.
	 *
	 * The aside sits on the ground of the layout. Put its content in a
	 * {@link SidebarLayoutAside}, which has the surface of the content card.
	 * Muted text directly on the ground does not have the contrast of WCAG 1.4.3.
	 */
	aside?: ReactNode
	/** Keeps the header at the top of the content region in the inline layout. @defaultValue false */
	stickyHeader?: boolean
	/**
	 * The ref of the scroller of the layout: the content column, which holds the
	 * header, the body, and the footer. Give it to code that reads or sets the
	 * scroll of the content, such as a scroll restoration.
	 */
	scrollRef?: Ref<HTMLDivElement>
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
	 * descendant calling `close`, or the viewport widening to the inline layout.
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
 * a medium viewport, and inline when expanded. A content column hosts {@link SidebarLayoutHeader},
 * {@link SidebarLayoutBody}, and {@link SidebarLayoutFooter}.
 *
 * The Sidebar setting of `AppearanceProvider` selects the inline sidebar:
 * `'locked'` shows the inline panel, and `'offcanvas'` shows the floating sheet.
 * The selection is a class on the root element, which the server writes from a
 * cookie, so the first paint shows the correct sidebar. ⌘B
 * (Ctrl+B on other platforms) toggles the setting. A held chord toggles it one
 * time, and a press in a form field does not toggle it. When the setting
 * changes to `offcanvas` while the focus is in the panel, the focus moves to
 * the main landmark, as a skip does, so the next Tab does not start at the top
 * of the page.
 *
 * @remarks The layout has the height of the viewport, and the content column
 * scrolls in it at each width. The document does not scroll. The column
 * is a Tab stop only while it scrolls and holds no control, so a keyboard can
 * scroll content that has no control in it. Thus the scroll
 * restoration of a router, which sets the scroll of the document, does not
 * apply: give `scrollRef` to the code that restores the scroll. In the drawer
 * layout, the navbar is above the scroller, so the scroll bar starts below it.
 * The navbar is a region named "Navigation bar", which holds the menu button,
 * `navbar`, and `actions`. Inside the main landmark of another layout, the
 * navbar is not a region. The header scrolls with the content. In the inline
 * layout, the panel has the height of the layout and scrolls on its own. A
 * scroll that reaches the end of the panel stops there, and the content does
 * not move. There, `stickyHeader` keeps the header at the top of the scroller.
 * In print, the layout has the height of its content and does not scroll.
 *
 * The layout sets the top `scroll-padding` of its scroller to the height of the
 * header while the header sticks. A scroll into view, a jump to an anchor, and
 * the flight of a `Lightbox` photo then keep clear of the header.
 *
 * To show the layout inside another page, put it in a box that has a height.
 * Make the box a size container (`@container-size`). The layout then fills the
 * box and scrolls in it. The breakpoints of
 * `layout` follow the width of the viewport, not the width of the box. Thus a
 * narrow box on a wide screen still shows the inline panel. In a breakpoint
 * frame, such as an example of the docs, they follow the width of the frame.
 *
 * Its padding and the width of its inline panel follow the nearest density
 * scope. The floating sheet has the width of the panel at each step. The
 * floating sidebar is non-modal, so its peek never steals focus or locks body
 * scroll, but `backdrop` still dims the page behind it. The sheet closes when
 * the layout at the viewport becomes the drawer. The drawer and the floating
 * sheet have the name "Navigation".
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
 * It holds the children: {@link SidebarLayoutHeader} with the title of the
 * page, {@link SidebarLayoutBody}, and {@link SidebarLayoutFooter}. A reader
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
	stickyHeader = false,
	scrollRef,
	layout: layoutProp = OFFCANVAS_LAYOUT,
	onOpenChange,
	className,
	children,
	...props
}: SidebarLayoutProps) {
	const slots = k({ layout: withInitial(layoutProp, 'drawer'), stickyHeader })

	return (
		<LayoutOffcanvas layout={layoutProp} onOpenChange={onOpenChange}>
			<SidebarLayoutScope actions={actions} {...props} className={cn(slots.base, className)}>
				{/* The hot zone, the floating sheet, and its buffer. The hot zone takes no
				    focus, so the skip link after it is first in the tab order. */}
				<SidebarLayoutFloating>{sidebar}</SidebarLayoutFloating>

				<SidebarLayoutSkipLink />

				{/* Inline sidebar when locked. It hides while offcanvas. */}
				<SidebarLayoutPanel>{sidebar}</SidebarLayoutPanel>

				{/* Drawer sidebar. The root holds the drawer and its trigger in the navbar. */}
				<LayoutOffcanvasDrawer>
					<SidebarLayoutDrawerPanel>{sidebar}</SidebarLayoutDrawerPanel>

					{/* Navbar of the drawer layout. A named section, so the menu button, the
					    navbar, and the actions are in a landmark. Inside the main landmark of
					    another layout, they are in that landmark, and the section is not a
					    region (`Landmark`). The bar is above the scroller, so it does
					    not cover the content and is not a sticky bar. */}
					<Landmark as="section" label={messages.navigationBar} className={slots.navbar}>
						<Flex align="center">
							<SidebarLayoutMenuButton />
							{hasContent(navbar) && <div className="min-w-0 flex-1">{navbar}</div>}
							{hasContent(actions) && <div className={cn(slots.actions, 'ms-auto')}>{actions}</div>}
						</Flex>
					</Landmark>
				</LayoutOffcanvasDrawer>

				{/* The scroller of the layout. It holds the content: the main landmark of
				    the page, so the header with the title of the page is in it, and the
				    target of the skip link. Inside the main slot of another layout, the
				    content is a `<div>` (`Landmark`). */}
				<LayoutScroller
					as="div"
					stickyBars={stickyHeader}
					ref={scrollRef}
					className={slots.content.wrapper}
				>
					<SidebarLayoutMain data-slot="sidebar-content" className={slots.content.base}>
						{children}
					</SidebarLayoutMain>
				</LayoutScroller>

				{/* Inline aside: on the end edge, after the content. */}
				{hasContent(aside) && (
					<SidebarLayoutAsideColumn data-slot="sidebar-aside" className={slots.aside.base}>
						{aside}
					</SidebarLayoutAsideColumn>
				)}
			</SidebarLayoutScope>
		</LayoutOffcanvas>
	)
}

/** Props for {@link SidebarLayoutHeader}. The `<header>` takes the rest. */
export type SidebarLayoutHeaderProps = ComponentProps<'header'>

const headerClass = k().header.base

/**
 * Header slot for {@link SidebarLayout} (`data-slot="header"`). Renders the
 * layout's `actions` alongside its children in the inline layout.
 *
 * @remarks The header reads the values that change with the placement of
 * the layout and with `stickyHeader` from the content of the nearest layout,
 * as custom properties. Thus a header in a wrapper takes the values of its
 * layout. Outside a layout, the header has no top padding and does not stick.
 */
export function SidebarLayoutHeader({ children, className, ...props }: SidebarLayoutHeaderProps) {
	return (
		<LayoutBar {...props} data-slot="header" className={cn(headerClass, className)}>
			<div className="flex-1 min-w-0">{children}</div>
			<SidebarLayoutHeaderActions />
		</LayoutBar>
	)
}

/** Props for {@link SidebarLayoutBody} (`<main>` attributes); `ref` reaches the element that it renders. */
export type SidebarLayoutBodyProps = ComponentProps<'main'>

const bodyClass = k().body

/**
 * Body slot for {@link SidebarLayout} (`data-slot="body"`). It scrolls
 * with the content column at each width. It grows into the free height of the content
 * region, so the footer sits at the bottom of a short page. The content
 * column of the layout is the main landmark, so the header with the title of
 * the page is in it too, and the slot renders a `<div>`. Outside a layout, it
 * renders a `<main>`.
 */
export function SidebarLayoutBody({ className, ...props }: SidebarLayoutBodyProps) {
	return <Landmark as="main" data-slot="body" {...props} className={cn(bodyClass, className)} />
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

/** Props for {@link SidebarLayoutFooter} (`<footer>` attributes). */
export type SidebarLayoutFooterProps = ComponentProps<'footer'>

/** Footer slot for {@link SidebarLayout} (`data-slot="footer"`). */
export const SidebarLayoutFooter = createSlot('footer', 'footer', k().footer)
