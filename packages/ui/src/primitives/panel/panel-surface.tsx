'use client'

import type { HTMLMotionProps } from 'motion/react'
import { type ReactNode, useState } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { type A11yPanelRole, useA11yPanel } from '../../hooks/a11y/use-a11y-panel'
import { useOpenComplete } from '../../hooks/use-open-complete'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { PopoverGlassContext, useReaderSurface } from '../../primitives/glass/context'
import { k } from '../../recipes/kata/panel'
import { Overlay } from '../overlay'
import { useOverlayContainer } from '../overlay/use-overlay-container'
import * as m from '../reduced-motion/reduced-motion-elements'
import { PanelA11yContext, usePanelState } from './context'
import type { PanelOverlayProps } from './types'

/** A motion preset of a panel: the props that its slide gives to the animated element. */
type PanelMotion = Pick<HTMLMotionProps<'div'>, 'animate'>

/**
 * Props for {@link PanelSurface}: the `Overlay` knobs of the panel, the wiring
 * of the family, and the props of the animated panel element.
 *
 * @internal
 */
export type PanelSurfaceProps<P extends PanelMotion> = PanelOverlayProps &
	Omit<HTMLMotionProps<'div'>, 'children'> & {
		/** @defaultValue 'dialog' */
		role?: A11yPanelRole
		/**
		 * Gives the motion preset of the panel. `reduced` is the reduced-motion
		 * setting of the reader.
		 */
		motion: (reduced: boolean) => P
		onOpenComplete?: () => void
		/** The `aria-label` fallback of the panel. A registered title replaces it. */
		'aria-label'?: string
		children: ReactNode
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
 *   fallback.
 * - A click in the panel stops at the panel, so a clickable ancestor of the
 *   root does not see it. React carries a click in the portal up the component
 *   tree. A consumer `preventDefault()` does not let the click past the panel
 *   (CONVENTIONS.md §3.9).
 * - The panel has `tabindex="-1"`. When a touch opens the panel, the panel
 *   takes the focus and not its first field, so no on-screen keyboard opens
 *   (`useOverlayInitialFocus`). That focus waits until the panel arrives, so
 *   iOS does not scroll the page to a panel that is still outside the view.
 *   The panel has no focus outline. A script focus
 *   that comes after a focused field matches `:focus-visible`, and the outline
 *   of the browser then goes around the full panel. In forced colors, the
 *   outline of the panel edge stays, because its variant comes later in the
 *   CSS.
 * - The surface reads the Surfaces setting of the reader, or the glass of the
 *   popover that the panel replaces. The backdrop follows it, and is the
 *   backdrop of the panel group for each family. The panel clears the
 *   popover glass for its contents.
 * - A glass panel opens the glass cascade to its contents:
 *   `hannou.tint.glass` keys on `group-data-glass/glass`, which needs the named
 *   group and the attribute on one element. Rows inside then take their hover
 *   wash at double strength, because a 5% wash under a translucent panel reads
 *   as no hover. See `tint.glass` in `recipes/kiso/hannou/tint.ts`.
 * - A non-modal overlay turns off pointer events on its full-viewport root, so
 *   the page stays live. The panel turns them on again for itself.
 *
 * The wiring comes after the other props of the panel element, so the `id`, the
 * ARIA props, the motion, and the click handler are always those of the
 * family. The panel stamps `data-open` while it is open.
 *
 * @internal
 */
export function PanelSurface<P extends PanelMotion>({
	role = 'dialog',
	motion,
	onOpenComplete,
	'aria-label': ariaLabel,
	onClick,
	modal = true,
	dismissOnBackdrop,
	backdrop,
	container,
	initialFocus,
	returnFocusTo,
	className,
	children,
	...props
}: PanelSurfaceProps<P>) {
	// The root holds the state. One setter drives the Overlay and the close parts.
	const { open, setOpen, panelId } = usePanelState()

	// The Surfaces setting of the reader sets the glass cascade and the backdrop.
	// The backdrop of each family is the one of the panel group.
	const surface = useReaderSurface()

	const preset = motion(usePrefersReducedMotion())

	// Whether the panel is at rest in its open position. After a touch, the
	// overlay moves the focus in only then (`useOverlayInitialFocus`). A close
	// clears it, so the next open waits for its own arrival.
	const [arrived, setArrived] = useState(false)

	if (!open && arrived) setArrived(false)

	const { onAnimationComplete } = useOpenComplete(open, preset.animate, () => {
		setArrived(true)

		onOpenComplete?.()
	})

	// An overlay in a container seals only the container, and Tab goes on into
	// the page outside it. `aria-modal` would hide that page from assistive
	// technology while the keyboard still gets to it, so the panel states it
	// only when it covers the viewport (WCAG 4.1.2).
	const scoped = useOverlayContainer(container) != null

	const { ariaProps, a11y } = useA11yPanel(role, modal && !scoped)

	const panel = (
		<m.div
			{...props}
			{...preset}
			onAnimationComplete={onAnimationComplete}
			{...ariaProps}
			aria-label={ariaProps['aria-labelledby'] ? undefined : ariaLabel}
			id={panelId}
			tabIndex={-1}
			className={cn('outline-none', className)}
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
		</m.div>
	)

	return (
		<Overlay
			open={open}
			onOpenChange={setOpen}
			modal={modal}
			dismissOnBackdrop={dismissOnBackdrop}
			backdrop={backdrop}
			container={container}
			initialFocus={initialFocus}
			returnFocusTo={returnFocusTo}
			arrived={arrived}
			backdropClassName={k({ surface }).backdrop}
		>
			{panel}
		</Overlay>
	)
}
