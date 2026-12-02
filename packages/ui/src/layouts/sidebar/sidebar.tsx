'use client'

import { CornerDownLeft, Menu } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import {
	type ComponentProps,
	type MouseEvent,
	type PointerEvent,
	type ReactNode,
	type Ref,
	use,
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { defaultKeybindingsHandlerIgnore, type KeybindingFilter } from 'tinykeys'
import { Button } from '../../components/button'
import { Drawer, DrawerPanel, DrawerTrigger } from '../../components/drawer'
import { Icon } from '../../components/icon'
import { IconButton } from '../../components/icon-button'
import { Kbd } from '../../components/kbd'
import { Sheet, SheetPanel } from '../../components/sheet'
import { cn } from '../../core/cn'
import { useHydrated } from '../../hooks/use-hydrated'
import { useIsRtl } from '../../hooks/use-is-rtl'
import { useKeybindings } from '../../hooks/use-keybindings'
import { OFFCANVAS_LAYOUT, type OffcanvasLayout, useOffcanvas } from '../../hooks/use-offcanvas'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useStoredChoice } from '../../hooks/use-stored-choice'
import { SharedCurrentContext } from '../../primitives/current/context'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { useLandmark } from '../../primitives/landmark/context'
import { Landmark } from '../../primitives/landmark/landmark'
import { MountHold } from '../../primitives/mount'
import { useMountHold } from '../../primitives/mount/use-mount'
import { OffcanvasContext } from '../../primitives/offcanvas/context'
import { Portal } from '../../primitives/portal/portal'
import { SIDEBAR } from '../../providers/appearance/appearance-storage'
import { k } from '../../recipes/kata/sidebar-layout'
import { Flex } from '../../structure/flex'
import { hasContent } from '../../utilities/children'
import { createSlot } from '../../utilities/create-slot'
import type { Responsive } from '../../utilities/responsive'
import { scrollWithin } from '../../utilities/scroll-within'
import { readChoice, subscribeChoices, writeChoice } from '../../utilities/stored-choice'
import { SidebarLayoutContext } from './context'
import { useStickyBars } from './use-sticky-bars'

const messages = defineMessages({
	navigation: {
		id: 'ui.sidebarLayout.navigation',
		defaultMessage: 'Navigation',
		description:
			'The name of the panel that shows the navigation over the page: the drawer of a narrow page, and the sheet that a pointer opens at the edge of a wide page.',
	},
	navigationBar: {
		id: 'ui.sidebarLayout.navigationBar',
		defaultMessage: 'Navigation bar',
		description:
			'The name of the bar at the top of a narrow page that holds the button that opens the navigation.',
	},
	openNavigation: {
		id: 'ui.sidebarLayout.openNavigation',
		defaultMessage: 'Open navigation',
		description: 'The name of the menu button that opens the navigation of a narrow page.',
	},
	skipToContent: {
		id: 'ui.sidebarLayout.skipToContent',
		defaultMessage: 'Skip to content',
		description:
			'The link first in the tab order of a page that moves the focus past the navigation to the main content.',
	},
})

// The filter of the shortcut. It skips a press that an earlier handler took, so
// that one press toggles the setting one time when a page nests a layout. The
// tinykeys default also skips the OS auto-repeat of a held chord, so a held key
// toggles the setting one time. It also skips a keydown during an IME
// composition and a press in a form field.
const IGNORE_TAKEN_OR_FIELD: KeybindingFilter = (event) =>
	event.defaultPrevented || defaultKeybindingsHandlerIgnore(event)

// Brings the current item into view when the drawer mounts its panel. A
// function at module scope keeps one identity, so a render of the layout does
// not detach and attach the ref, and scroll again.
function scrollToCurrent(node: HTMLDivElement | null) {
	if (!node) return

	const current = node.querySelector<HTMLElement>('[data-current]')

	if (current) scrollWithin(current, { block: 'center' })
}

// Writes the other sidebar mode. The handler reads the stored choice, not a
// rendered value, so a press always toggles the current mode.
function toggleSidebar(event: KeyboardEvent) {
	event.preventDefault()

	writeChoice(SIDEBAR, readChoice(SIDEBAR) === 'offcanvas' ? 'locked' : 'offcanvas')
}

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
 * floating {@link Sheet} when the sidebar is offcanvas), or a {@link Drawer}.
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
	ref,
	...props
}: SidebarLayoutProps) {
	const { open, setOpen, close, layout, inline } = useOffcanvas({
		layout: layoutProp,
		onOpenChange,
	})

	// The floating sheet docks flush to the start edge. The sheet resolves `start`
	// itself, but its flush offset is a physical class, so it keys on the same read.
	const rtl = useIsRtl()

	const slots = k({ layout, side: rtl ? 'right' : 'left' })

	const intl = useIntl()

	const [floatingOpen, setFloatingOpen] = useState(false)

	const [stored] = useStoredChoice(SIDEBAR)

	// The mode decides whether the inline panel is in the markup, so the server
	// render and the hydration render take the fallback mode. The
	// `sidebar-offcanvas` root mark hides the panel until hydration ends.
	const mode = useHydrated() ? stored : SIDEBAR.fallback

	const [prevMode, setPrevMode] = useState(mode)

	// Resets the floating sheet to closed when the sidebar mode changes. The
	// sheet opens only from the hot zone, which shows only while offcanvas.
	if (prevMode !== mode) {
		setPrevMode(mode)

		setFloatingOpen(false)
	}

	// The floating sheet is a part of the inline layout. A touch peek stays open
	// until a tap outside it, so the sheet also closes when the layout at the
	// viewport becomes the drawer, as when a tablet turns.
	if (floatingOpen && !inline) setFloatingOpen(false)

	useKeybindings({ '$mod+KeyB': toggleSidebar }, { ignore: IGNORE_TAKEN_OR_FIELD })

	// The peek closes when a hovering pointer leaves it. A finger fires
	// `pointerleave` as it lifts, so a touch peek stays open for the tap inside it,
	// and a tap outside the non-modal sheet closes it.
	const closeOnLeave = useCallback((event: PointerEvent) => {
		if (event.pointerType !== 'touch') setFloatingOpen(false)
	}, [])

	const offcanvasValue = useMemo(() => ({ close }), [close])

	const { scroller: setStickyScroller, bar: setBar, measure } = useStickyBars()

	// The content scrolls in its own box, and the document does not scroll. While
	// the box scrolls and holds no control, it is a Tab stop. While it holds a
	// control, the arrow keys scroll it from that control, so it adds no stop and
	// no ring around the whole page. The sticky bars read the scroller, so the
	// `scrollRef` of the app joins it.
	const scrollRegionRef = useScrollRegion({ onlyWithoutControls: true })

	const setScroller = useComposedRefs<HTMLDivElement>(setStickyScroller, scrollRegionRef, scrollRef)

	// A change of `stickyHeader` makes the header stick or stop to stick at the
	// same size. No resize tells the bars about it, so the layout measures them
	// again. The mount needs no measure, as the refs measure as they attach.
	const measuredStickyRef = useRef(stickyHeader)

	useLayoutEffect(() => {
		if (measuredStickyRef.current === stickyHeader) return

		measuredStickyRef.current = stickyHeader

		measure()
	}, [measure, stickyHeader])

	// Inside the main slot of another layout, the page has its skip link.
	const enclosed = useLandmark() === 'main'

	const mainId = useId()

	// The content column: the main landmark of the page and the target of the skip link.
	const mainRef = useRef<HTMLElement>(null)

	// The link moves the focus to the main landmark itself. The hash would scroll
	// only, and a router can read a change of the hash as a navigation.
	const skipToMain = useCallback((event: MouseEvent) => {
		event.preventDefault()

		if (mainRef.current) focusSkipTarget(mainRef.current)
	}, [])

	// The inline panel of the sidebar.
	const panelRef = useRef<HTMLDivElement>(null)

	// The inline panel shows in the inline layout while the sidebar is locked.
	// Else CSS hides it, and the drawer or the floating sheet can hold a second
	// copy of the sidebar. The hidden copy rests in a hidden Activity, so it runs
	// no effects and only the copy that shows acts. The server and the hydration
	// render read the inline layout and the locked mode, so the panel shows there
	// and the markup holds it for the first paint.
	const panelHold = useMountHold(inline && mode !== 'offcanvas', 'always')

	// The aside shows in the inline layout only, and CSS hides it in the drawer
	// layout. There it rests in a hidden Activity too, so its content does not run
	// while no one sees it.
	const asideHold = useMountHold(inline, 'always')

	// The aside scrolls on its own. While it scrolls, it is a tab stop, so a
	// keyboard can scroll content that has no control in it.
	const asideScrollRef = useScrollRegion()

	// A change to offcanvas hides the inline panel. If the panel holds the focus,
	// as after ⌘B on a sidebar item, the browser drops the focus to `<body>` at the
	// next render, and the next Tab starts at the top of the page (WCAG 2.4.3).
	// The change of the choice and this listener are in the same task, before that
	// render, so the focus is still in the panel here. It goes to the main
	// landmark, as a skip does.
	useEffect(
		() =>
			subscribeChoices(() => {
				if (readChoice(SIDEBAR) !== 'offcanvas') return

				if (!panelRef.current?.contains(document.activeElement)) return

				if (mainRef.current) focusSkipTarget(mainRef.current)
			}),
		[],
	)

	const layoutValue = useMemo(
		() => ({ actions, bar: setBar, layout, stickyHeader }),
		[actions, setBar, layout, stickyHeader],
	)

	// The copies of `sidebar` share the value of an uncontrolled Sidebar.
	const [currentValue, setCurrentValue] = useState<string | null | undefined>(undefined)

	const sharedCurrent = useMemo(
		() => ({ value: currentValue, setValue: setCurrentValue }),
		[currentValue],
	)

	const sidebarCopy = <SharedCurrentContext value={sharedCurrent}>{sidebar}</SharedCurrentContext>

	return (
		<SidebarLayoutContext value={layoutValue}>
			<div data-slot="sidebar-layout" {...props} ref={ref} className={cn(slots.base, className)}>
				{/* Hot zone to peek the floating sidebar. It shows only while offcanvas. */}
				<div
					aria-hidden
					className={slots.floating.peek}
					onPointerEnter={() => setFloatingOpen(true)}
				/>

				{/* Skip link: first in the tab order, and visible only with the focus. The
				    hot zone before it takes no focus. */}
				{!enclosed && (
					<Button
						href={`#${mainId}`}
						onClick={skipToMain}
						variant="plain"
						color="inherit"
						// The key tells the reader to press Enter. Its icon is decorative, so
						// the name of the link stays its text.
						suffix={
							<Kbd>
								<Icon icon={CornerDownLeft} />
							</Kbd>
						}
						className={slots.skip}
					>
						{intl.formatMessage(messages.skipToContent)}
					</Button>
				)}

				{/* Inline sidebar when locked. It hides while offcanvas. */}
				<div ref={panelRef} data-slot="sidebar-panel" className={slots.panel}>
					<MountHold hold={panelHold} name="sidebar-panel">
						{sidebarCopy}
					</MountHold>
				</div>

				{/* Inline sidebar: sheet when offcanvas. Non-modal so the hover-revealed
				    peek doesn't steal focus or lock body scroll, but `backdrop` still
				    blurs and dims the page behind it. */}
				<Sheet open={floatingOpen} onOpenChange={setFloatingOpen}>
					<SheetPanel
						side="start"
						width="fit"
						modal={false}
						backdrop
						aria-label={intl.formatMessage(messages.navigation)}
						// The peek closes when the pointer leaves, or on a tap outside it, so it has
						// no Close row.
						footer={null}
						className={slots.floating.sheet}
					>
						<div
							className={slots.floating.body}
							onPointerEnter={() => setFloatingOpen(true)}
							onPointerLeave={closeOnLeave}
						>
							{sidebarCopy}
						</div>
					</SheetPanel>
				</Sheet>

				{/* Buffer beside the floating sidebar; keeps it open while the pointer lingers
				    within 40px. It goes through the same portal as the sheet, which carries the
				    density scope that sets the width of the sheet, so it starts at the far edge
				    of the sheet at each step. */}
				<Portal open={floatingOpen}>
					<div
						aria-hidden
						className={slots.floating.buffer}
						onPointerEnter={() => setFloatingOpen(true)}
						onPointerLeave={closeOnLeave}
					/>
				</Portal>

				{/* Drawer sidebar. The root holds the drawer and its trigger in the navbar. */}
				<Drawer open={open} onOpenChange={setOpen}>
					{/* A nav item and the close of `SidebarHeader` close the navigation, so it has no Close row. */}
					<DrawerPanel footer={null} aria-label={intl.formatMessage(messages.navigation)}>
						<OffcanvasContext value={offcanvasValue}>
							<div ref={scrollToCurrent} className="contents">
								{sidebarCopy}
							</div>
						</OffcanvasContext>
					</DrawerPanel>

					{/* Navbar of the drawer layout. A named section, so the menu button, the
					    navbar, and the actions are in a landmark. Inside the main landmark of
					    another layout, they are in that landmark, and the section is not a
					    region (`Landmark`). The bar is above the scroller, so it does
					    not cover the content and is not a sticky bar. */}
					<Landmark
						as="section"
						aria-label={intl.formatMessage(messages.navigationBar)}
						className={slots.navbar}
					>
						<Flex align="center">
							<DrawerTrigger>
								<IconButton aria-label={intl.formatMessage(messages.openNavigation)} icon={Menu} />
							</DrawerTrigger>
							{hasContent(navbar) && <div className="min-w-0 flex-1">{navbar}</div>}
							{hasContent(actions) && <div className={cn(slots.actions, 'ms-auto')}>{actions}</div>}
						</Flex>
					</Landmark>
				</Drawer>

				{/* The scroller of the layout. It holds the content: the main landmark of
				    the page, so the header with the title of the page is in it, and the
				    target of the skip link. Inside the main slot of another layout, it is
				    a `<div>` (`Landmark`). */}
				<div ref={setScroller} className={slots.content.wrapper}>
					<Landmark
						as="main"
						id={enclosed ? undefined : mainId}
						ref={mainRef}
						data-slot="sidebar-content"
						className={slots.content.base}
					>
						{children}
					</Landmark>
				</div>

				{/* Inline aside: on the end edge, after the content. */}
				{hasContent(aside) && (
					<div ref={asideScrollRef} data-slot="sidebar-aside" className={slots.aside.base}>
						<MountHold hold={asideHold} name="sidebar-aside">
							{aside}
						</MountHold>
					</div>
				)}
			</div>
		</SidebarLayoutContext>
	)
}

/** Props for {@link SidebarLayoutHeader}. The `<header>` takes the rest. */
export type SidebarLayoutHeaderProps = ComponentProps<'header'>

/**
 * Header slot for {@link SidebarLayout} (`data-slot="header"`). Renders the
 * layout's `actions` alongside its children in the inline layout.
 */
export function SidebarLayoutHeader({
	ref,
	children,
	className,
	...props
}: SidebarLayoutHeaderProps) {
	const layout = use(SidebarLayoutContext)

	const actions = layout?.actions

	// The header joins the sticky bars, as it sticks in the inline layout with `stickyHeader`.
	const setHeader = useComposedRefs<HTMLElement>(layout?.bar, ref)

	// Outside a layout, the header takes the default layout.
	const placement = layout?.layout ?? OFFCANVAS_LAYOUT

	// The header reads `stickyHeader` from its own layout, so the header of a
	// nested layout keeps the prop of that layout.
	const sticky = layout?.stickyHeader ?? false

	const slots = k({ layout: placement, stickyHeader: sticky })

	return (
		<header
			{...props}
			ref={setHeader}
			data-slot="header"
			className={cn(slots.header.base, className)}
		>
			<div className="flex-1 min-w-0">{children}</div>
			{hasContent(actions) && <div className={slots.header.actions}>{actions}</div>}
		</header>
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

/**
 * Moves the focus to the target of a skip link. A target that a script cannot
 * focus takes `tabindex="-1"` until it loses the focus. A permanent
 * `tabindex` would let a click on the text of the main landmark focus it, and
 * the next Tab would then go to the first control of the landmark, and not to
 * the control after the click.
 *
 * @internal
 */
function focusSkipTarget(target: HTMLElement) {
	if (!target.hasAttribute('tabindex')) {
		target.setAttribute('tabindex', '-1')

		target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
	}

	focusFromInput(target)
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
