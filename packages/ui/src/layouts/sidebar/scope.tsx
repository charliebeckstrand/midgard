'use client'

import { CornerDownLeft, Menu } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import {
	type ComponentProps,
	type MouseEvent,
	type PointerEvent,
	type ReactNode,
	use,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from 'react'
import { defaultKeybindingsHandlerIgnore, type KeybindingFilter } from 'tinykeys'
import { Button } from '../../components/button'
import { DrawerPanel, DrawerTrigger } from '../../components/drawer'
import { Icon } from '../../components/icon'
import { IconButton } from '../../components/icon-button'
import { Kbd } from '../../components/kbd'
import { Sheet, SheetPanel } from '../../components/sheet'
import { useKeybindings } from '../../hooks/use-keybindings'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useStoredChoice } from '../../hooks/use-stored-choice'
import { SharedCurrentContext } from '../../primitives/current/context'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { useLandmark } from '../../primitives/landmark/context'
import { Landmark } from '../../primitives/landmark/landmark'
import { useLayoutOffcanvas } from '../../primitives/layout/context'
import { LayoutOffcanvasHold } from '../../primitives/layout/layout-offcanvas'
import { MountHold } from '../../primitives/mount'
import { useMountHold } from '../../primitives/mount/use-mount'
import { OffcanvasContext } from '../../primitives/offcanvas/context'
import { Portal } from '../../primitives/portal/portal'
import { SIDEBAR } from '../../providers/appearance/appearance-storage'
import { k } from '../../recipes/kata/sidebar-layout'
import { hasContent } from '../../utilities/children'
import { scrollWithin } from '../../utilities/scroll-within'
import { readChoice, subscribeChoices, writeChoice } from '../../utilities/stored-choice'
import { SidebarLayoutContext, useSidebarLayoutScope } from './context'

const messages = defineMessages({
	navigation: {
		id: 'ui.sidebarLayout.navigation',
		defaultMessage: 'Navigation',
		description:
			'The name of the panel that shows the navigation over the page: the drawer of a narrow page, and the sheet that a pointer opens at the edge of a wide page.',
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
 * Moves the focus to the target of a skip link. A target that a script cannot
 * focus takes `tabindex="-1"` until it loses the focus. A permanent
 * `tabindex` would let a click on the text of the main landmark focus it, and
 * the next Tab would then go to the first control of the landmark, and not to
 * the control after the click.
 */
function focusSkipTarget(target: HTMLElement) {
	if (!target.hasAttribute('tabindex')) {
		target.setAttribute('tabindex', '-1')

		target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
	}

	focusFromInput(target)
}

/** Props for {@link SidebarLayoutScope}: the root `<div>` of the layout. @internal */
export type SidebarLayoutScopeProps = ComponentProps<'div'> & {
	/** The actions of the layout, which the header shows in the inline layout. */
	actions?: ReactNode
}

/**
 * The client scope of `SidebarLayout`, and its root `<div>`. It holds the
 * state that the client parts of the layout share: the sidebar mode, the
 * floating sheet, the value that the copies of the sidebar share, and the
 * main landmark. It also binds ⌘B, and moves the focus out of the panel when
 * the panel hides. It reads the placement from the nearest `LayoutOffcanvas`.
 *
 * @internal
 */
export function SidebarLayoutScope({ actions, ...props }: SidebarLayoutScopeProps) {
	const { inline, layout } = useLayoutOffcanvas()

	const [floatingOpen, setFloatingOpen] = useState(false)

	// The mode decides whether the inline panel is in the markup, so the server
	// render and the hydration render take the fallback mode. The
	// `sidebar-offcanvas` root mark hides the panel until hydration ends.
	const [mode] = useStoredChoice(SIDEBAR)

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

	const mainId = useId()

	const mainRef = useRef<HTMLElement>(null)

	const panelRef = useRef<HTMLDivElement>(null)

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

	// The copies of `sidebar` share the value of an uncontrolled Sidebar.
	const [currentValue, setCurrentValue] = useState<string | null | undefined>(undefined)

	const shared = useMemo(() => ({ value: currentValue, setValue: setCurrentValue }), [currentValue])

	const locked = mode !== 'offcanvas'

	const value = useMemo(
		() => ({
			actions,
			layout,
			locked,
			floatingOpen,
			setFloatingOpen,
			shared,
			mainId,
			mainRef,
			panelRef,
		}),
		[actions, layout, locked, floatingOpen, shared, mainId],
	)

	return (
		<SidebarLayoutContext value={value}>
			<div data-slot="sidebar-layout" {...props} />
		</SidebarLayoutContext>
	)
}

/** Props for a part that holds a copy of the sidebar. @internal */
export type SidebarLayoutCopyProps = {
	/** The copy of the sidebar. */
	children: ReactNode
}

/**
 * The floating sidebar of the inline layout while the sidebar is offcanvas: the
 * hot zone at the start edge, the sheet that it opens, and the buffer beside
 * the sheet. The sheet holds a copy of the sidebar.
 *
 * @internal
 */
export function SidebarLayoutFloating({ children }: SidebarLayoutCopyProps) {
	const { layout, floatingOpen, setFloatingOpen, shared } = useSidebarLayoutScope()

	const intl = useIntl()

	const slots = k({ layout }).floating

	const peek = useCallback(() => setFloatingOpen(true), [setFloatingOpen])

	// The peek closes when a hovering pointer leaves it. A finger fires
	// `pointerleave` as it lifts, so a touch peek stays open for the tap inside it,
	// and a tap outside the non-modal sheet closes it.
	const closeOnLeave = useCallback(
		(event: PointerEvent) => {
			if (event.pointerType !== 'touch') setFloatingOpen(false)
		},
		[setFloatingOpen],
	)

	return (
		<>
			{/* Hot zone to peek the floating sidebar. It shows only while offcanvas,
			    and it takes no focus. */}
			<div aria-hidden className={slots.peek} onPointerEnter={peek} />

			{/* Non-modal so the hover-revealed peek doesn't steal focus or lock body
			    scroll, but `backdrop` still blurs and dims the page behind it. */}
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
					className={slots.sheet}
				>
					<div className={slots.body} onPointerEnter={peek} onPointerLeave={closeOnLeave}>
						<SharedCurrentContext value={shared}>{children}</SharedCurrentContext>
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
					className={slots.buffer}
					onPointerEnter={peek}
					onPointerLeave={closeOnLeave}
				/>
			</Portal>
		</>
	)
}

/**
 * The skip link of the layout: first in the tab order, and visible only with
 * the focus. It moves the focus to the main landmark. Inside the main landmark
 * of another layout, the page has its skip link, so it renders nothing.
 *
 * @internal
 */
export function SidebarLayoutSkipLink() {
	const { mainId, mainRef } = useSidebarLayoutScope()

	const intl = useIntl()

	const enclosed = useLandmark() === 'main'

	// The link moves the focus to the main landmark itself. The hash would scroll
	// only, and a router can read a change of the hash as a navigation.
	const skipToMain = useCallback(
		(event: MouseEvent) => {
			event.preventDefault()

			if (mainRef.current) focusSkipTarget(mainRef.current)
		},
		[mainRef],
	)

	if (enclosed) return null

	return (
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
			className={k().skip}
		>
			{intl.formatMessage(messages.skipToContent)}
		</Button>
	)
}

/**
 * The inline panel of the sidebar, which holds a copy of the sidebar. It shows
 * in the inline layout while the sidebar is locked. Else CSS hides it, and the
 * drawer or the floating sheet can hold a second copy of the sidebar. The
 * hidden copy rests in a hidden Activity, so it runs no effects and only the
 * copy that shows acts. The server and the hydration render read the inline
 * layout and the locked mode, so the panel shows there and the markup holds it
 * for the first paint.
 *
 * @internal
 */
export function SidebarLayoutPanel({ children }: SidebarLayoutCopyProps) {
	const { inline } = useLayoutOffcanvas()

	const { layout, locked, panelRef, shared } = useSidebarLayoutScope()

	const hold = useMountHold(inline && locked, 'always')

	return (
		<div ref={panelRef} data-slot="sidebar-panel" className={k({ layout }).panel}>
			<MountHold hold={hold} name="sidebar-panel">
				<SharedCurrentContext value={shared}>{children}</SharedCurrentContext>
			</MountHold>
		</div>
	)
}

/**
 * The panel of the navigation drawer, which holds a copy of the sidebar. A nav
 * item and the close of `SidebarHeader` close the drawer, so it has no Close
 * row. It brings the current item into view when it opens.
 *
 * @internal
 */
export function SidebarLayoutDrawerPanel({ children }: SidebarLayoutCopyProps) {
	const { close } = useLayoutOffcanvas()

	const { shared } = useSidebarLayoutScope()

	const intl = useIntl()

	const offcanvas = useMemo(() => ({ close }), [close])

	return (
		<DrawerPanel footer={null} aria-label={intl.formatMessage(messages.navigation)}>
			<OffcanvasContext value={offcanvas}>
				<div ref={scrollToCurrent} className="contents">
					<SharedCurrentContext value={shared}>{children}</SharedCurrentContext>
				</div>
			</OffcanvasContext>
		</DrawerPanel>
	)
}

/** The menu button in the navbar of the drawer layout, which opens the navigation drawer. @internal */
export function SidebarLayoutMenuButton() {
	const intl = useIntl()

	return (
		<DrawerTrigger>
			<IconButton aria-label={intl.formatMessage(messages.openNavigation)} icon={Menu} />
		</DrawerTrigger>
	)
}

/** Props for {@link SidebarLayoutMain}: the attributes of the landmark. @internal */
export type SidebarLayoutMainProps = ComponentProps<'main'>

/**
 * The content of the layout: the main landmark of the page, and the target of
 * the skip link. Inside the main landmark of another layout, it is a `<div>`
 * (`Landmark`) with no id, as the page has its own skip link.
 *
 * @internal
 */
export function SidebarLayoutMain({ ref, ...props }: SidebarLayoutMainProps) {
	const { mainId, mainRef } = useSidebarLayoutScope()

	const enclosed = useLandmark() === 'main'

	const composedRef = useComposedRefs<HTMLElement>(mainRef, ref)

	return <Landmark as="main" id={enclosed ? undefined : mainId} {...props} ref={composedRef} />
}

/** Props for {@link SidebarLayoutAsideColumn}: the attributes of the column. @internal */
export type SidebarLayoutAsideColumnProps = ComponentProps<'div'>

/**
 * The column of the `aside` of the layout. It scrolls on its own. While it
 * scrolls, it is a tab stop, so a keyboard can scroll content that has no
 * control in it. It shows in the inline layout only, and CSS hides it in the
 * drawer layout. There its content rests in a hidden Activity, so it does not
 * run while no one sees it.
 *
 * @internal
 */
export function SidebarLayoutAsideColumn({
	ref,
	children,
	...props
}: SidebarLayoutAsideColumnProps) {
	const scrollRegionRef = useScrollRegion()

	const composedRef = useComposedRefs<HTMLDivElement>(scrollRegionRef, ref)

	return (
		<div {...props} ref={composedRef}>
			<LayoutOffcanvasHold name="sidebar-aside">{children}</LayoutOffcanvasHold>
		</div>
	)
}

/**
 * The `actions` of the enclosing layout in its header. They show in the inline
 * layout only, as the navbar holds them in the drawer layout. Outside a layout,
 * it renders nothing.
 *
 * @internal
 */
export function SidebarLayoutHeaderActions() {
	const scope = use(SidebarLayoutContext)

	if (!scope || !hasContent(scope.actions)) return null

	return <div className={k({ layout: scope.layout }).header.actions}>{scope.actions}</div>
}
