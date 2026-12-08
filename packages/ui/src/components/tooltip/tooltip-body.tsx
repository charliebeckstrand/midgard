'use client'

import type { ComponentProps } from 'react'
import { useLayoutEffect, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { FloatingSurface } from '../../primitives/floating/floating-surface'
import { useFocusReachable } from '../../primitives/focus/use-focus-reachable'
import { useResolvedGlass } from '../../primitives/glass/context'
import * as m from '../../primitives/motion/motion-elements'
import { k } from '../../recipes/kata/tooltip'
import { useTooltipContext } from './context'
import type { TooltipContentProps } from './tooltip-content'

// The state of a `<Tooltip>` loads with its panel, so the first open of a
// tooltip takes one fetch.
export { TooltipStateHost, TooltipStateRoot } from './tooltip-state-root'

/** Props for {@link TooltipPanel}: the props of the `m.div` with no motion. */
type TooltipPanelProps = Omit<ComponentProps<typeof m.div>, keyof typeof k.motion>

/**
 * The animated bubble of {@link TooltipBody}. It reads `instant` from context,
 * not from a prop. The exit keeps the props of the last open render, and only
 * the close tells whether a sibling closed the tooltip. A context gets to the
 * exiting subtree, so the exit reads the value of the close.
 */
function TooltipPanel(props: TooltipPanelProps) {
	const { instant } = useTooltipContext()

	// The scale moves `transform`, which `MotionConfig` does not hold still, so the
	// panel reads the setting itself (WCAG 2.3.3).
	const motion = usePrefersReducedMotion() ? k.still : k.motion

	const preset = instant ? k.instant : motion

	return <m.div {...preset} {...props} />
}

/**
 * The panel of {@link TooltipContent}, in a module of its own. It carries
 * Motion and the floating surface, so `TooltipContent` loads it on demand.
 * `TooltipPointer` and `TooltipAnchor` render it directly.
 * @internal
 */
export function TooltipBody({
	size,
	className,
	surfaceClassName,
	glass: glassProp,
	children,
}: TooltipContentProps) {
	const {
		open,
		interactive,
		takesPointer,
		setFloating,
		getReference,
		floatingStyles,
		getFloatingProps,
		floatingContext,
		reportTabbable,
		reportFocus,
	} = useTooltipContext()

	const glass = useResolvedGlass(glassProp) === 'glass'

	// State, not a ref: the panel mounts a commit after the portal node exists,
	// and the probe has to run against the node React attaches.
	const [panel, setPanel] = useState<HTMLDivElement | null>(null)

	const hasTabbable = useFocusReachable(panel)

	// Reported only while the panel is mounted. A closed tooltip keeps the last
	// state, so the trigger relation does not change between two opens.
	useLayoutEffect(() => {
		if (panel) reportTabbable?.(hasTabbable)
	}, [panel, hasTabbable, reportTabbable])

	return (
		<FloatingSurface
			open={open}
			setFloating={setFloating}
			reference={getReference}
			floatingStyles={floatingStyles}
			getFloatingProps={getFloatingProps}
			className={surfaceClassName}
			// A panel that a hover opens takes the pointer, so the reader can move
			// onto the content and it stays (WCAG 2.2 SC 1.4.13). Only an interactive
			// panel manages the focus. A panel that code places lets the pointer
			// through. `pointer-events` is inherited, so this gates the whole panel.
			style={{ pointerEvents: takesPointer ? 'auto' : 'none' }}
			// An interactive panel that holds a tabbable control is a non-modal
			// dialog in the tab order of its trigger: Tab from the trigger goes into
			// the panel controls, and Tab after the last control goes to the element
			// after the trigger. The manager is mounted for the whole open lifetime
			// of an interactive tooltip and turned off until the probe finds a
			// tabbable control, one commit after the panel mounts. The manager then
			// starts in place, and the panel does not remount. A close from inside
			// the panel gives the focus back to the trigger (`useFloatingFocusReturn`).
			focus={
				interactive && floatingContext
					? { context: floatingContext, mode: hasTabbable ? 'tab-order' : 'off' }
					: undefined
			}
			data-slot="tooltip-content"
			density={size}
		>
			<TooltipPanel
				ref={setPanel}
				onFocus={() => reportFocus?.(true)}
				// A move out of the panel ends the hold, also a blur to nothing while
				// the panel is open, such as a press on text. The blur of a close does
				// not: the surface turns `inert` and blurs the focused element before
				// the focus goes back (`FloatingSurface`).
				onBlur={(event) => {
					if (event.currentTarget.contains(event.relatedTarget)) return

					if (event.relatedTarget === null && event.currentTarget.closest('[inert]')) return

					reportFocus?.(false)
				}}
				// Half the glass marker; the `group/glass` class of the glass surface is
				// the other half. See `onGlass` in `recipes/kiso/iro/ramp.ts`.
				data-glass={dataAttr(glass)}
				className={cn(k({ surface: glass ? 'glass' : 'flat' }).base, className)}
			>
				{children}
			</TooltipPanel>
		</FloatingSurface>
	)
}
