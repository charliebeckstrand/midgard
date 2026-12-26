'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { usePanelFit } from '../../hooks/use-panel-fit'
import { Density } from '../../primitives/density/context'
import { useReaderGlass } from '../../primitives/glass/context'
import { MotionHeightContext } from '../../primitives/motion/context'
import type { PanelRootProps } from '../../primitives/panel/panel-root'
import { PanelRoot } from '../../primitives/panel/panel-root'
import { PanelSurface } from '../../primitives/panel/panel-surface'
import type { PanelOverlayProps } from '../../primitives/panel/types'
import type { DialogPanelVariants, scale } from '../../recipes/kata/dialog'
import { k } from '../../recipes/kata/dialog'
import type { Responsive } from '../../utilities/responsive'
import { withInitial } from '../../utilities/responsive'
import { dialogCeiling } from './dialog-ceiling'
import { DialogClose, DialogDefaultFooter } from './slots'

/** Where a {@link DialogPanel} floats: at the foot (`bottom`), in the middle (`center`), or near the `top`. */
export type DialogAlign = 'bottom' | 'center' | 'top'

/** How a {@link DialogPanel} takes its height: `auto` snaps to its content, and `fit` travels to it. */
export type DialogHeight = 'auto' | 'fit'

/** Props for {@link Dialog}: the open state, controlled or uncontrolled. */
export type DialogProps = PanelRootProps

/**
 * Props for {@link DialogPanel}: the `width` variant, align, dismissal, the
 * surface, and accessible naming. The animated panel `<div>` takes the rest,
 * except the keys that Motion gives a meaning of its own. The panel sets its
 * `id` and its ARIA wiring after the rest.
 */
export type DialogPanelProps = Omit<DialogPanelVariants, 'surface'> &
	PanelOverlayProps &
	Omit<
		ComponentProps<'div'>,
		'children' | 'role' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
	> & {
		/**
		 * Fires when the panel has finished arriving: it is up, at rest, and covering
		 * whatever it covers.
		 *
		 * The counterpart to `onOpenChange`, which reports the state being *asked for*: this
		 * one reports it having *landed*. Use it for anything that has to hold until the panel
		 * is actually up. That means measuring it, or starting work that must not compete
		 * with the animation. Either beats guessing at the motion with a matching delay.
		 *
		 * Deliberately named for the open, not for the animation, so it holds if
		 * the motion of the panel changes. A
		 * transition the user's reduced-motion preference collapses still resolves, and so
		 * still reports.
		 *
		 * Once per arrival, and never for a close.
		 *
		 * @see {@link DrawerPanelProps.onOpenComplete} for the same contract on the sibling panel.
		 */
		onOpenComplete?: () => void
		/**
		 * Fires when the exit of the panel is done and the panel is out of the page.
		 * Once per close, and never for an open.
		 *
		 * @see {@link DrawerPanelProps.onCloseComplete} for the same contract on the sibling panel.
		 */
		onCloseComplete?: () => void
		/**
		 * The density step of the panel content. Omit it to take the step of the
		 * nearest density scope of the dialog, which the portal carries. A step
		 * makes the panel a density scope.
		 */
		size?: ScaleStep<typeof scale>
		/**
		 * Where the panel floats: at the foot (`bottom`), in the middle
		 * (`center`), or near the `top`. The panel stops 1rem short of each edge
		 * of the screen, and clear of the home indicator, and fades in. A per-breakpoint map sets the place from
		 * each breakpoint, mobile-first. A single value sets it at each width.
		 * @defaultValue 'center'
		 */
		align?: Responsive<DialogAlign>
		/**
		 * How the panel takes the height of its content. The panel is as tall as
		 * its content in both, up to a cap.
		 *
		 * With `auto`, a change of the content changes the height in one step.
		 *
		 * With `fit`, the panel measures each new height and travels to it, as a
		 * Drawer with `height="fit"` does. With either value, the panel stops at
		 * its insets (`align`). Use `fit` for a panel whose content
		 * swaps, such as the steps under a breadcrumb, or a Segment between two
		 * views of different heights. Content that animates its own height, such
		 * as an Accordion or a Collapse, then moves the panel on each frame. The
		 * travel takes no time under reduced motion.
		 *
		 * @defaultValue 'auto'
		 */
		height?: DialogHeight
		children: ReactNode
		/**
		 * Shows the footer row with the standard Close button while no `DialogFooter`
		 * is in the children. Give other actions in a `DialogFooter`, which replaces
		 * that row.
		 *
		 * @defaultValue true
		 */
		footer?: boolean
		/**
		 * Dialog role. Use `'alertdialog'` for confirmations and other prompts that
		 * require a response before proceeding.
		 * @defaultValue 'dialog'
		 */
		role?: 'dialog' | 'alertdialog'
		/**
		 * Accessible name for dialogs without a visible `DialogTitle` (e.g. a command
		 * palette). Ignored once a `DialogTitle` registers.
		 */
		'aria-label'?: string
		/** Root slot identifier. Wrappers override it to stamp their own name. */
		'data-slot'?: string
	}

/**
 * A modal dialog that opens from its trigger. It holds the open state,
 * controlled (`open`/`onOpenChange`) or uncontrolled (`defaultOpen`), and gives
 * it to `<DialogTrigger>` and `<DialogPanel>`. It renders no element. A trigger
 * in the root opens an uncontrolled dialog. Escape, the backdrop, and
 * `<DialogClose>` close it, and focus then goes back to the trigger.
 *
 * @example
 * ```tsx
 * <Dialog>
 *   <DialogTrigger>
 *     <Button>Open</Button>
 *   </DialogTrigger>
 *   <DialogPanel>
 *     <DialogTitle>Title</DialogTitle>
 *   </DialogPanel>
 * </Dialog>
 * ```
 *
 * @see {@link DialogPanel} for the surface and its props.
 */
export function Dialog(props: DialogProps) {
	return <PanelRoot {...props} />
}

/**
 * The surface of a {@link Dialog}, rendered in an `Overlay` with focus trapping and
 * backdrop dismiss. It reads the open state of the enclosing `<Dialog>`. An explicit `size`
 * opens a density scope on the panel, so descendants scale in step. By default it
 * floats in the middle at each width (`align`). The
 * surface follows the Surfaces setting of the reader: flat by default, glass for
 * `'glass'`. The panel has no `glass` prop, and a `<GlassProvider>` does not
 * change it. The phone dialogs of a `DatePicker` and a `ColorPicker` take the
 * glass of the popover that they replace. `Confirm` and `CommandPalette` are dialogs, so they follow the
 * same setting. Compose `<DialogClose>`
 * and the slot family (`<DialogContent>`, `<DialogHeader>`, `<DialogTitle>`,
 * `<DialogDescription>`, `<DialogBody>`, `<DialogFooter>`) within. With no
 * `<DialogFooter>` in its children, the dialog shows a footer with the standard Close
 * button.
 *
 * @remarks
 * A registered `<DialogTitle>` supplies `aria-labelledby` and takes precedence over the
 * `aria-label` fallback. Set `role='alertdialog'` for prompts that demand a response. The
 * panel, its close parts, and its dismissal share the open-state setter of the root.
 * A click in the panel stops at the panel, so it does not reach a clickable ancestor of the
 * Dialog. On a phone, the panel stays above the on-screen keyboard of a field in it, and
 * its `<DialogBody>` scrolls to the field when the keyboard would cover it. The panel
 * goes back to its place and its height in one motion as the keyboard goes down. With a
 * `container`, the panel stays in the box of that element. The
 * breakpoints of `align`, which select the place of the panel, still read the viewport,
 * or the width of the breakpoint frame that holds the container. The
 * panel stamps `data-open` while it is open.
 */
export function DialogPanel({
	size,
	align: alignProp = 'center',
	width,
	height = 'auto',
	className,
	children,
	footer,
	ref,
	...props
}: DialogPanelProps) {
	const surface = useReaderGlass()

	// A map with no `initial` value floats in the middle there.
	const align = withInitial(alignProp, 'center')

	// A `fit` panel travels between the heights of its content. No drag holds
	// the height of a dialog.
	const fit = usePanelFit({
		enabled: height === 'fit',
		dragged: false,
		getCeiling: dialogCeiling,
		transition: k.fit,
	})

	// The fit reads the node. A consumer `ref` joins it.
	const panelRef = useComposedRefs(fit.ref, ref)

	const slots = k({ surface, width, align })

	return (
		<PanelSurface
			data-slot="dialog"
			{...props}
			data-density={size}
			motion={() => k.motion}
			// A floating panel goes back in one motion as the on-screen keyboard goes down.
			keyboard="travel"
			ref={panelRef}
			className={cn(slots.base, className)}
		>
			{/* Content that moves its own height tells a `fit` panel, which then follows it. An
			`auto` panel gives `null`, so its content does not tell a `fit` panel outside it. */}
			<MotionHeightContext value={height === 'fit' ? fit.host : null}>
				<Density step={size}>
					{children}
					{footer === false ? null : (
						<DialogDefaultFooter>
							<DialogClose />
						</DialogDefaultFooter>
					)}
				</Density>
			</MotionHeightContext>
		</PanelSurface>
	)
}
