'use client'

import { Menu } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps, PointerEvent, ReactNode, RefObject } from 'react'
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeybindingFilter } from 'tinykeys'
import { defaultKeybindingsHandlerIgnore } from 'tinykeys'
import { ButtonReveal } from '../../components/button/button-reveal'
import { ButtonSkip } from '../../components/button/button-skip'
import { DrawerPanel, DrawerTrigger } from '../../components/drawer'
import { IconButton } from '../../components/icon-button'
import { Sheet, SheetPanel, SheetTrigger } from '../../components/sheet'
import { useKeybindings } from '../../hooks/use-keybindings'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useStoredChoice } from '../../hooks/use-stored-choice'
import { SharedCurrentContext } from '../../primitives/current/context'
import { focusSkipTarget } from '../../primitives/focus/focus-skip-target'
import { useFocusHide } from '../../primitives/focus/use-focus-hide'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { useLandmark } from '../../primitives/landmark/context'
import { Landmark } from '../../primitives/landmark/landmark'
import { useLayoutOffcanvas } from '../../primitives/layout/context'
import type { LayoutOffcanvasRegionProps } from '../../primitives/layout/layout-offcanvas'
import {
	LayoutOffcanvasHold,
	LayoutOffcanvasRegion,
} from '../../primitives/layout/layout-offcanvas'
import { MountHold } from '../../primitives/mount'
import { useMountHold } from '../../primitives/mount/use-mount'
import { OffcanvasContext } from '../../primitives/offcanvas/context'
import { Portal } from '../../primitives/portal/portal'
import { SIDEBAR } from '../../providers/appearance/appearance-storage'
import { k } from '../../recipes/kata/sidebar-layout'
import { scrollWithin } from '../../utilities/scroll-within'
import { readChoice, writeChoice } from '../../utilities/stored-choice'
import { SidebarLayoutContext, SidebarLayoutScopeContext, useSidebarLayoutScope } from './context'

const messages = defineMessages({
	navigation: {
		id: 'ui.sidebarLayout.navigation',
		defaultMessage: 'Navigation',
		description:
			'The name of the panel that shows the navigation over the page: the drawer of a narrow page, and the sheet at the edge of a wide page that hides its sidebar. It also names the region of the page that holds the button that opens that sheet.',
	},
	openNavigation: {
		id: 'ui.sidebarLayout.openNavigation',
		defaultMessage: 'Open navigation',
		description:
			'The name of the button that opens the navigation: the menu button of a narrow page, and the button that a wide page with a hidden sidebar shows while it has the focus.',
	},
})

// The filter of the shortcut. It skips a press that an earlier handler took, so
// that one press toggles the setting one time when a page nests a layout. The
// tinykeys default also skips the OS auto-repeat of a held chord, so a held key
// toggles the setting one time. It also skips a keydown during an IME
// composition and a press in a form field.
const IGNORE_TAKEN_OR_FIELD: KeybindingFilter = (event) =>
	event.defaultPrevented || defaultKeybindingsHandlerIgnore(event)

// The current item of the navigation. A Tab, a Segment item, and a tab panel in the
// sidebar have `data-current` too, and each has a role.
const CURRENT_ITEM = '[data-current]:not([role="tab"], [role="radio"], [role="tabpanel"])'

// Brings the current item into view when the drawer mounts its panel. A
// function at module scope keeps one identity, so a render of the layout does
// not detach and attach the ref, and scroll again.
function scrollToCurrent(node: HTMLDivElement | null) {
	if (!node) return

	const current = node.querySelector<HTMLElement>(CURRENT_ITEM)

	if (current) scrollWithin(current, { block: 'center' })
}

// Writes the other sidebar mode. The handler reads the stored choice, not a
// rendered value, so a press always toggles the current mode.
function toggleSidebar(event: KeyboardEvent) {
	event.preventDefault()

	writeChoice(SIDEBAR, readChoice(SIDEBAR) === 'offcanvas' ? 'locked' : 'offcanvas')
}

/** Props for {@link SidebarLayoutScope}: the root `<div>` of the layout. @internal */
export type SidebarLayoutScopeProps = ComponentProps<'div'>

/**
 * The client scope of `SidebarLayout`, and its root `<div>`. It holds the
 * state that the client parts of the layout share: the sidebar mode, the
 * floating sheet, the value that the copies of the sidebar share, and the
 * main landmark. It also binds ⌘B. It reads the placement from the nearest `LayoutOffcanvas`.
 *
 * @internal
 */
export function SidebarLayoutScope(props: SidebarLayoutScopeProps) {
	const { inline, layout } = useLayoutOffcanvas()

	const [floatingOpen, setFloatingOpen] = useState(false)

	// The mode decides whether the inline panel is in the markup, so the server
	// render and the hydration render take the fallback mode. The
	// `sidebar-offcanvas` root mark hides the panel until hydration ends.
	const [mode] = useStoredChoice(SIDEBAR)

	const [prevMode, setPrevMode] = useState(mode)

	// Resets the floating sheet to closed when the sidebar mode changes. The hot
	// zone and the button that open the sheet show only while offcanvas.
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

	// The copies of `sidebar` share the value of an uncontrolled Sidebar.
	const [currentValue, setCurrentValue] = useState<string | null | undefined>(undefined)

	const shared = useMemo(() => ({ value: currentValue, setValue: setCurrentValue }), [currentValue])

	const locked = mode !== 'offcanvas'

	const value = useMemo(
		() => ({
			layout,
			locked,
			floatingOpen,
			setFloatingOpen,
			shared,
			mainId,
			mainRef,
			panelRef,
		}),
		[layout, locked, floatingOpen, shared, mainId],
	)

	return (
		<SidebarLayoutContext value={layout}>
			<SidebarLayoutScopeContext value={value}>
				<div data-slot="sidebar-layout" {...props} />
			</SidebarLayoutScopeContext>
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
 * "Open navigation" button, the hot zone at the start edge, the sheet that each
 * one opens, and the buffer beside the sheet. The sheet holds a copy of the
 * sidebar.
 *
 * The hot zone takes only a pointer, so the button is the way in for a
 * keyboard (WCAG 2.1.1). It shows only while it has the focus, as the skip link
 * before it does. It is in a region named "Navigation", so each control of the
 * page is in a landmark.
 *
 * The sheet that the hot zone opens is a peek: it is not modal, and it closes
 * when the pointer leaves it. The sheet that the button opens is modal, so it
 * takes the focus. Escape, a press outside it, its close button, or a
 * navigation item closes it.
 *
 * @internal
 */
export function SidebarLayoutFloating({ children }: SidebarLayoutCopyProps) {
	const { inline } = useLayoutOffcanvas()

	const { layout, locked, floatingOpen, setFloatingOpen, shared, mainRef, panelRef } =
		useSidebarLayoutScope()

	const intl = useIntl()

	const slots = k({ layout }).floating

	// Whether the button opened the sheet. It stays through the exit, so the
	// sheet is modal until it is out of the page and gives the focus back.
	const [modal, setModal] = useState(false)

	const peek = useCallback(() => {
		if (!floatingOpen) setModal(false)

		setFloatingOpen(true)
	}, [floatingOpen, setFloatingOpen])

	// The press opens the sheet itself. The root reports no change when a peek is
	// open, and the press then makes the peek modal.
	const openModal = useCallback(() => {
		setModal(true)

		setFloatingOpen(true)
	}, [setFloatingOpen])

	const offcanvas = useMemo(
		() => (modal ? { close: () => setFloatingOpen(false), inline: true } : null),
		[modal, setFloatingOpen],
	)

	const buttonRef = useRef<HTMLButtonElement>(null)

	const shown = inline && !locked

	// The button hides with the focus on it after ⌘B, or when the layout becomes
	// the drawer.
	useFocusToMain(buttonRef, shown)

	// The sheet also closes when the button hides. The focus then goes to the
	// inline panel, or to the content of the drawer layout.
	const returnRef = useRef<HTMLElement | null>(null)

	useLayoutEffect(() => {
		returnRef.current = shown ? null : (inline ? panelRef : mainRef).current
	}, [shown, inline, mainRef, panelRef])

	// The peek closes when a hovering pointer leaves it. A finger fires
	// `pointerleave` as it lifts, so a touch peek stays open for the tap inside it,
	// and a tap outside the non-modal sheet closes it. A pen that lifts enters no
	// element, so its peek stays open too. A pen that moves onto the page closes it.
	// React puts the window in the `relatedTarget` of its event, so the native event tells.
	const closeOnLeave = useCallback(
		(event: PointerEvent) => {
			const lifted = event.pointerType === 'pen' && event.nativeEvent.relatedTarget === null

			if (event.pointerType !== 'touch' && !lifted) setFloatingOpen(false)
		},
		[setFloatingOpen],
	)

	return (
		<Sheet open={floatingOpen} onOpenChange={setFloatingOpen}>
			<Landmark as="section" label={messages.navigation} hidden={!shown}>
				<SheetTrigger>
					<ButtonReveal ref={buttonRef} onClick={openModal}>
						{intl.formatMessage(messages.openNavigation)}
					</ButtonReveal>
				</SheetTrigger>
			</Landmark>

			{/* Hot zone to peek the floating sidebar. It shows only while offcanvas,
			    and it takes no focus. */}
			<div aria-hidden className={slots.peek} onPointerEnter={peek} />

			{/* Non-modal so the hover-revealed peek doesn't steal focus or lock body
			    scroll, but `backdrop` still blurs and dims the page behind it. */}
			<SheetPanel
				side="start"
				width="fit"
				modal={modal}
				backdrop
				returnFocusTo={returnRef}
				aria-label={intl.formatMessage(messages.navigation)}
				// The peek closes when the pointer leaves, or on a tap outside it, so it has
				// no Close row. In the modal sheet, the close of `SidebarHeader` shows.
				footer={false}
				className={slots.sheet}
			>
				<OffcanvasContext value={offcanvas}>
					<div
						className={slots.body}
						onPointerEnter={peek}
						onPointerLeave={modal ? undefined : closeOnLeave}
					>
						<SharedCurrentContext value={shared}>{children}</SharedCurrentContext>
					</div>
				</OffcanvasContext>
			</SheetPanel>

			{/* Buffer beside the floating sidebar; keeps it open while the pointer lingers
			    within 40px. It goes through the same portal as the sheet, which carries the
			    density scope that sets the width of the sheet, so it starts at the far edge
			    of the sheet at each step. */}
			<Portal open={floatingOpen && !modal}>
				<div
					aria-hidden
					className={slots.buffer}
					onPointerEnter={peek}
					onPointerLeave={closeOnLeave}
				/>
			</Portal>
		</Sheet>
	)
}

/**
 * The skip link of the layout ({@link ButtonSkip}), which names the main
 * landmark of the layout.
 *
 * @internal
 */
export function SidebarLayoutSkipLink() {
	const { mainId } = useSidebarLayoutScope()

	return <ButtonSkip targetId={mainId} />
}

/** A call that moves the focus to the main landmark, as the skip link does. */
function useMoveToMain(): () => void {
	const { mainRef } = useSidebarLayoutScope()

	return () => {
		if (mainRef.current) focusSkipTarget(mainRef.current)
	}
}

/**
 * Moves the focus to the main landmark when `column` hides with the focus in
 * it, as after ⌘B on a sidebar item, or when a tablet turns and the layout
 * becomes the drawer ({@link useFocusHide}). The nearest element around the
 * column is the skip link, so the focus goes where that link goes.
 *
 * @internal
 */
function useFocusToMain(column: RefObject<HTMLElement | null>, shown: boolean): void {
	useFocusHide(column, shown, useMoveToMain())
}

/**
 * A region of a bar that shows in one layout ({@link LayoutOffcanvasRegion}). It
 * gives its focus to the main landmark, as the columns do.
 *
 * @internal
 */
export function SidebarLayoutRegion(props: Omit<LayoutOffcanvasRegionProps, 'moveFocus'>) {
	return <LayoutOffcanvasRegion {...props} moveFocus={useMoveToMain()} />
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

	const { layout, locked, shared, panelRef } = useSidebarLayoutScope()

	const shown = inline && locked

	const hold = useMountHold(shown, 'always')

	useFocusToMain(panelRef, shown)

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
 * When the layout becomes inline, the drawer closes and its menu button hides.
 * The focus then goes to the first control of the inline panel, or of the
 * content while the sidebar is offcanvas.
 *
 * @internal
 */
export function SidebarLayoutDrawerPanel({ children }: SidebarLayoutCopyProps) {
	const { close, inline } = useLayoutOffcanvas()

	const { shared, locked, mainRef, panelRef } = useSidebarLayoutScope()

	// `null` keeps the default target, the menu button.
	const returnRef = useRef<HTMLElement | null>(null)

	useLayoutEffect(() => {
		returnRef.current = inline ? (locked ? panelRef : mainRef).current : null
	}, [inline, locked, mainRef, panelRef])

	const intl = useIntl()

	const offcanvas = useMemo(() => ({ close }), [close])

	return (
		<DrawerPanel
			footer={false}
			returnFocusTo={returnRef}
			aria-label={intl.formatMessage(messages.navigation)}
		>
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

	const columnRef = useRef<HTMLDivElement>(null)

	const composedRef = useComposedRefs<HTMLDivElement>(scrollRegionRef, columnRef, ref)

	useFocusToMain(columnRef, useLayoutOffcanvas().inline)

	return (
		<div {...props} ref={composedRef}>
			<LayoutOffcanvasHold name="sidebar-aside">{children}</LayoutOffcanvasHold>
		</div>
	)
}
