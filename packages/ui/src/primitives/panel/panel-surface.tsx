'use client'

import type { HTMLMotionProps } from 'motion/react'
import { PresenceContext } from 'motion/react'
import type { ReactNode } from 'react'
import { use, useEffectEvent, useLayoutEffect, useMemo, useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import type { A11yRelation } from '../../hooks/a11y/use-a11y-scope'
import { useA11yScope } from '../../hooks/a11y/use-a11y-scope'
import { useAriaIds } from '../../hooks/use-aria-ids'
import { useHydrated } from '../../hooks/use-hydrated'
import { useOpenComplete } from '../../hooks/use-open-complete'
import { usePainted } from '../../hooks/use-painted'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import type { DelayedFocus } from '../focus/focus-delay'
import { delayFocus } from '../focus/focus-delay'
import { opensKeyboard } from '../focus/focus-keyboard'
import { PopoverGlassContext, useReaderGlass } from '../glass/context'
import type { MotionHeightHost } from '../motion/context'
import * as m from '../motion/motion-elements'
import type { OverlayProps } from '../overlay/overlay'
import { Overlay } from '../overlay/overlay'
import { useOverlayContainer } from '../overlay/use-overlay-container'
import type { PanelA11yContextValue } from './context'
import { PanelA11yContext, usePanelState } from './context'
import type { PanelOverlayProps } from './types'

/** The Title labels the panel, and the Description describes it. */
const PANEL_SLOTS = {
	title: 'labelledby',
	description: 'describedby',
} as const satisfies Record<string, A11yRelation>

/**
 * A motion preset of a panel: the props that its slide gives to the animated
 * element. `delayFocus` is `true` for a preset that starts the panel outside
 * the view (`ugoki.panel`). The panel then focuses `initialFocus` when it
 * arrives, not at the open, unless the target opens the on-screen keyboard.
 */
type PanelMotion = Pick<HTMLMotionProps<'div'>, 'initial' | 'animate'> & { delayFocus?: boolean }

/**
 * Props for {@link PanelSurface}: the `Overlay` knobs of the panel, the wiring
 * of the family, and the props of the animated panel element.
 *
 * @internal
 */
export type PanelSurfaceProps<P extends PanelMotion> = PanelOverlayProps &
	Omit<HTMLMotionProps<'div'>, 'children'> & {
		/** @defaultValue 'dialog' */
		role?: 'dialog' | 'alertdialog'
		/**
		 * Gives the motion preset of the panel. `reduced` is the reduced-motion
		 * setting of the reader.
		 */
		motion: (reduced: boolean) => P
		/** How the overlay follows the on-screen keyboard (`Overlay`). @defaultValue 'follow' */
		keyboard?: 'follow' | 'travel'
		/** Takes the swipe of the dim behind the panel (`Overlay`). */
		dimSwipeRef?: OverlayProps['dimSwipeRef']
		/** The `fit` panel that follows the travel of the overlay (`Overlay`). @defaultValue null */
		heightHost?: MotionHeightHost | null
		onOpenComplete?: () => void
		onCloseComplete?: () => void
		/** The `aria-label` fallback of the panel. A registered title replaces it. */
		'aria-label'?: string
		children: ReactNode
	}

/**
 * Splits the props of the dialog from the other props of the panel element:
 * the `aria-*` props and the key handlers. The dialog is the root of the
 * overlay, and the root takes the focus at the open, so a key handler on the
 * panel would not see the keys until Tab moves the focus into the panel.
 */
function splitRoot<T extends object>(props: T): { root: Record<string, unknown>; props: T } {
	const root: Record<string, unknown> = {}

	const other: Record<string, unknown> = {}

	for (const [key, value] of Object.entries(props)) {
		if (key.startsWith('aria-') || key.startsWith('onKey')) root[key] = value
		else other[key] = value
	}

	return { root, props: other as T }
}

/**
 * The animated panel element. A panel that mounts at rest plays no entrance:
 * the move of an overlay that was open in the server render into its portal.
 * It is in its place at the mount, so it calls `onRest` then. The call waits for hydration, because the
 * move remounts the panel.
 *
 * The enter and the exit each start one frame after the commit that asks for
 * them (`usePainted`). Motion sets the start time of an animation in script. The
 * first frame after an open mounts and paints the panel, and the first frame
 * after a close can render the page. Thus an animation that starts in the commit
 * is almost done when that frame shows, and the reader sees a jump. The panel
 * waits at the start of its motion for that frame.
 *
 * An open during the exit does not wait. The exit goes on during a wait, so it
 * could end before Motion sees the open. The panel thus turns back at once.
 */
function PanelPane({
	onRest,
	animate,
	children,
	...props
}: Omit<HTMLMotionProps<'div'>, 'children'> & { onRest: () => void; children: ReactNode }) {
	const presence = use(PresenceContext)

	const atRest = presence?.initial === false

	const present = presence?.isPresent ?? true

	const painted = usePainted(present, atRest || null)

	const hydrated = useHydrated()

	const rest = useEffectEvent(onRest)

	useLayoutEffect(() => {
		if (atRest && hydrated) rest()
	}, [atRest, hydrated])

	// Motion reads the presence to start the exit. A panel that closes before its
	// enter starts has no exit to show, so it does not wait. The content reads the
	// real presence, so a surface in it closes at once with the panel.
	const held =
		presence && !present && painted === true ? { ...presence, isPresent: true } : presence

	return (
		<PresenceContext value={held}>
			<m.div {...props} animate={painted === null ? undefined : animate}>
				<PresenceContext value={presence}>{children}</PresenceContext>
			</m.div>
		</PresenceContext>
	)
}

/**
 * The surface that Dialog, Sheet, and Drawer share: the `Overlay`, the animated
 * panel, and the accessible-name context of its slots. It reads the open state
 * of the root. A panel gives its own props to the surface as they are, so one
 * rule holds across the family:
 *
 * - `modal` is `true` unless the consumer sets `false`. A modal panel in a
 *   container seals only the container, so it has no `aria-modal`. The page
 *   outside the container stays live.
 * - The slide moves `transform`, which `MotionConfig` does not hold still, so
 *   the panel reads the reduced-motion setting itself (WCAG 2.3.3).
 * - A registered title supplies `aria-labelledby` and replaces the `aria-label`
 *   fallback. A consumer `aria-labelledby` or `aria-describedby` joins the
 *   ids of the slots, so a slot that is absent does not remove it.
 * - A click in the panel stops at the panel, so a clickable ancestor of the
 *   root does not see it. React carries a click in the portal up the component
 *   tree. A consumer `preventDefault()` does not let the click past the panel
 *   (CONVENTIONS.md §3.9).
 * - The root of the overlay is the dialog: it has the role, the name, and the
 *   `id` of the panel. It does not move, and the panel slides in inside it.
 *   The overlay focuses the root at the open, so the focus never goes to an
 *   element that is outside the view, and no on-screen keyboard opens
 *   (`useInitialFocus`). A panel that slides in (a preset with
 *   `delayFocus`) gives the focus to its `initialFocus` when it arrives
 *   (`delayFocus`). At the start of the slide, the target is outside the
 *   view, and a focus on it makes iOS scroll the page, also with
 *   `preventScroll`. A focus that the reader moved stays.
 * - A field that opens the on-screen keyboard (`opensKeyboard`) takes the
 *   focus at the open, also in a panel that slides in. iOS opens the
 *   keyboard only for a focus in the press that opened the panel, so a focus
 *   at the arrival opens no keyboard. The keyboard scrolls to show its field
 *   in any case, and the overlay fits the visual viewport over the keyboard.
 * - The surface reads the Surfaces setting of the reader, or the glass of the
 *   popover that the panel replaces. The dim of the page under the overlay
 *   follows it. The panel clears the popover glass for its contents.
 * - A glass panel opens the glass cascade to its contents:
 *   `hannou.tint.glass` keys on `group-data-glass/glass`, which needs the named
 *   group and the attribute on one element. Rows inside then take their hover
 *   wash at double strength, because a 5% wash under a translucent panel reads
 *   as no hover. See `tint.glass` in `recipes/kiso/hannou/tint.ts`.
 * - A non-modal overlay turns off pointer events on its full-viewport root, so
 *   the page stays live. The panel turns them on again for itself.
 *
 * The motion and the click handler come after the other props of the panel
 * element, so they are always those of the family. The ARIA props, of the
 * family and of the consumer, the key handlers of the consumer, and the `id`
 * of the family go on the root of the overlay. The `aria-controls` of the
 * trigger names that `id`, so a consumer `id` does not replace it. The `role`
 * and the `aria-modal` of the family come last. The panel stamps `data-open` while it is open.
 *
 * @internal
 */
export function PanelSurface<P extends PanelMotion>({
	role = 'dialog',
	motion,
	keyboard,
	dimSwipeRef,
	heightHost,
	onOpenComplete,
	onCloseComplete,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	'aria-describedby': ariaDescribedby,
	onClick,
	modal = true,
	dismissOnBackdrop,
	backdrop,
	container,
	initialFocus,
	returnFocusTo,
	className,
	children,
	...rest
}: PanelSurfaceProps<P>) {
	// The dialog is the root of the overlay, so the ARIA props and the key
	// handlers of the consumer go there too.
	const { root, props } = splitRoot(rest)

	// The root holds the state. One setter drives the Overlay and the close parts.
	const { open, setOpen, panelId, paneId } = usePanelState()

	// The Surfaces setting of the reader sets the glass cascade and the dim of the page.
	const surface = useReaderGlass()

	const { delayFocus: arrival = false, ...preset } = motion(usePrefersReducedMotion())

	const rootRef = useRef<HTMLDivElement>(null)

	// The focus of the target at the arrival, one for each open. The root holds
	// the focus until the panel is in its place. A close cancels it. A
	// non-modal panel leaves the focus alone, as the overlay does at the open.
	const arrivalFocusRef = useRef<DelayedFocus | null>(null)

	useLayoutEffect(() => {
		if (!open || !arrival || !modal) return

		const land = delayFocus(() => initialFocus?.current, { from: () => rootRef.current })

		arrivalFocusRef.current = land

		return () => {
			land.cancel()

			arrivalFocusRef.current = null
		}
	}, [open, arrival, modal, initialFocus])

	const focusArrival = () => arrivalFocusRef.current?.()

	const { onAnimationComplete } = useOpenComplete(open, preset.animate, () => {
		focusArrival()

		onOpenComplete?.()
	})

	// An overlay in a container or a viewport frame seals only that box. The
	// page outside it stays in the accessibility tree and takes presses, and
	// with a `container` of the caller, Tab goes on into it. `aria-modal` would
	// hide that page from assistive technology while the user still gets to
	// it, so the panel states it only when it covers the viewport (WCAG 4.1.2).
	const scoped = useOverlayContainer(container) != null

	const scope = useA11yScope({ slots: PANEL_SLOTS })

	const a11y = useMemo<PanelA11yContextValue>(
		() => ({
			titleId: scope.ids.title,
			descriptionId: scope.ids.description,
			registerTitle: scope.register.title,
			registerDescription: scope.register.description,
		}),
		[scope.ids, scope.register],
	)

	const labelledby = useAriaIds(ariaLabelledby, scope.ariaProps['aria-labelledby'])

	const describedby = useAriaIds(ariaDescribedby, scope.ariaProps['aria-describedby'])

	const panel = (
		<PanelPane
			{...props}
			{...preset}
			onRest={focusArrival}
			onAnimationComplete={onAnimationComplete}
			id={paneId}
			className={className}
			onClick={composeEventHandlers(onClick, (event) => event.stopPropagation(), {
				checkForDefaultPrevented: false,
			})}
			data-glass={dataAttr(surface === 'glass')}
			data-open={dataAttr(open)}
		>
			{/* The popover glass is for this panel only, not for a panel inside it. */}
			<PopoverGlassContext value={false}>
				<PanelA11yContext value={a11y}>{children}</PanelA11yContext>
			</PopoverGlassContext>
		</PanelPane>
	)

	return (
		<Overlay
			open={open}
			onOpenChange={setOpen}
			onCloseComplete={onCloseComplete}
			modal={modal}
			dismissOnBackdrop={dismissOnBackdrop}
			backdrop={backdrop}
			keyboard={keyboard}
			dimSwipeRef={dimSwipeRef}
			heightHost={heightHost}
			container={container}
			initialFocus={() => {
				const target = initialFocus?.current

				return !arrival || opensKeyboard(target) ? target : null
			}}
			returnFocusTo={returnFocusTo}
			surface={surface}
			{...root}
			role={role}
			aria-modal={ariaAttr(modal && !scoped)}
			aria-labelledby={labelledby}
			aria-describedby={describedby}
			aria-label={labelledby ? undefined : ariaLabel}
			id={panelId}
			ref={rootRef}
		>
			{panel}
		</Overlay>
	)
}
