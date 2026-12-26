'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import { usePanelFit } from '../../hooks/use-panel-fit'
import { usePanelResize } from '../../hooks/use-panel-resize'
import { usePanelSwipe } from '../../hooks/use-panel-swipe'
import { Density } from '../../primitives/density/context'
import { useReaderGlass } from '../../primitives/glass/context'
import { MotionHeightContext } from '../../primitives/motion/context'
import { usePanelState } from '../../primitives/panel/context'
import type { PanelRootProps } from '../../primitives/panel/panel-root'
import { PanelRoot } from '../../primitives/panel/panel-root'
import { PanelSurface } from '../../primitives/panel/panel-surface'
import type { PanelOverlayProps } from '../../primitives/panel/types'
import type { DrawerPanelVariants, scale } from '../../recipes/kata/drawer'
import { k } from '../../recipes/kata/drawer'
import type { DimSwipe } from '../../utilities/dim-swipe'
import { drawerBody, drawerCeiling, drawerFloor } from './drawer-floor'
import { DrawerHandle } from './drawer-handle'
import { DrawerClose, DrawerDefaultFooter } from './slots'

/** Props for {@link Drawer}: the open state, controlled or uncontrolled. */
export type DrawerProps = PanelRootProps

/**
 * Props for {@link DrawerPanel}: panel `height`, density `size` scope, dismissal, and accessible naming.
 * The animated panel `<div>` takes the rest, except the keys that Motion gives
 * a meaning of its own. The panel sets its `id` and its ARIA wiring after the rest.
 */
export type DrawerPanelProps = Omit<DrawerPanelVariants, 'surface' | 'height'> &
	PanelOverlayProps &
	Omit<
		ComponentProps<'div'>,
		'children' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
	> & {
		/**
		 * Fires when the panel has finished arriving: it is docked, at rest, and covering
		 * whatever it covers.
		 *
		 * The counterpart to `onOpenChange`, which reports the state being *asked for*: this
		 * one reports it having *landed*. Use it for anything that has to hold until the panel
		 * is actually up. Do not guess at the slide with a matching delay.
		 *
		 * Deliberately named for the open, not for the animation. It fires whether or not the
		 * panel animated. It fires on the enter slide's landing. A slide the user's
		 * reduced-motion preference collapses still resolves, and so still reports. That is the same property the accordion's hold relies on to
		 * unmount a closed panel.
		 *
		 * Once per arrival, and never for a close. A panel that is open in the server
		 * render is part of the page and does not arrive, so it does not report, as a
		 * `Collapse` that mounts open does not.
		 */
		onOpenComplete?: () => void
		/**
		 * Fires when the exit of the panel is done and the panel is out of the page.
		 *
		 * The close counterpart of `onOpenComplete`. `onOpenChange` reports the close when
		 * it is asked for, while the panel still slides out. Use this for work that has
		 * to wait until the panel is gone, such as a clear of the content that the panel
		 * shows. A slide that the reduced-motion preference of the reader collapses still
		 * reports.
		 *
		 * Once per close, and never for an open. A reopen during the exit stops the exit,
		 * so that close does not report.
		 */
		onCloseComplete?: () => void
		/**
		 * The density step of the panel content. Omit it to take the step of the
		 * nearest density scope of the drawer, which the portal carries. A step
		 * makes the panel a density scope.
		 */
		size?: ScaleStep<typeof scale>
		/**
		 * How much of the screen the panel docks over.
		 *
		 * `auto` and `fit` grow to the content. `half` and `full` fix the height
		 * instead, for a panel whose own body scrolls. It suits a detail panel beside
		 * the thing it describes, or a form that owns the screen while it is up.
		 *
		 * The two grown steps differ in where they stop, and in whether the panel
		 * travels there. `auto` stops short of the top edge, which is what a drawer is
		 * for: the page it came from stays visible behind it. It also snaps, since a
		 * box sized by what it holds has no second length to interpolate against.
		 *
		 * `fit` takes the whole screen when the content asks for that much. It
		 * measures each new height, so the panel grows or shrinks into it rather than
		 * jumping. It is the answer wherever the panel's own content decides how tall
		 * it is, which is two cases in practice. Content that animates its own
		 * height, such as an Accordion, a Collapse, or a Tree, moves the panel with
		 * it on each frame, and the panel adds no travel on top.
		 *
		 * One is a panel whose content is *swapped*, under a breadcrumb, a back step,
		 * or a detail opened from a list. There a fixed height fits one step and
		 * strands the rest, and a snapping one resizes under the reader's hand.
		 *
		 * The other is a panel that simply has a size, and whose last part is the one
		 * the reader is heading for. That part is a form's final field, or an action
		 * row. `auto`'s stop short of the edge is above such a panel on a tall window,
		 * and under it on a short one. The difference is a field below the fold of a
		 * body nothing announced as scrollable.
		 *
		 * `full` squares the top corners, because a rounded corner against the screen
		 * edge reads as a panel that failed to reach it. `fit` squares them on the
		 * steps that stand it there. A drag of the `handle` squares them where it
		 * leaves `half` or `full` at the top edge, and rounds them where it leaves the
		 * panel below that edge.
		 *
		 * The body scrolls within the panel whichever is set, so no height ever
		 * strands content; it decides where the panel stops, not what fits.
		 * @defaultValue 'auto'
		 */
		height?: DrawerPanelVariants['height']
		/**
		 * Gives a panel with a fixed height (`half` or `full`) a drag handle: a grip on
		 * its top edge that resizes the panel. On `auto` and `fit` it shows no grip.
		 *
		 * The drag sets the height directly, rather than stepping between the `height`
		 * variants. The reader is deciding how much of the screen the panel gets, and
		 * the answer is wherever they let go. `height` still states where it opens.
		 * The drag stops at the chrome that does not scroll: the handle, a header,
		 * and a footer. The grip is a window splitter, so the arrow keys resize too.
		 *
		 * A panel grown to its content (`auto` or `fit`) does not resize, so it shows
		 * no grip. A shorter panel hides content behind a scroll, and a taller one
		 * adds empty space.
		 *
		 * The grip does not close the panel. A swipe down on the rest of the panel,
		 * `Escape`, the backdrop, and the close controls do that. While a pointer drags, `Escape` and the
		 * context menu of a mouse cancel the drag. The panel then goes back to its
		 * size before the press, and stays open.
		 *
		 * A resize is the drawer's own state, and reports nowhere. Nothing outside it
		 * needs to hold a pixel height that only means anything on the screen it was
		 * set on.
		 *
		 * @defaultValue false
		 */
		handle?: boolean
		children: ReactNode
		/**
		 * Shows the footer row with the standard Close button while no `DrawerFooter`
		 * is in the children. Give other actions in a `DrawerFooter`, which replaces
		 * that row.
		 *
		 * @defaultValue true
		 */
		footer?: boolean
		/**
		 * Accessible name for drawers without a visible `DrawerTitle`. Ignored once a
		 * `DrawerTitle` registers.
		 */
		'aria-label'?: string
	}

/**
 * A panel that slides up from the bottom of the screen when its trigger opens
 * it. It holds the open state, controlled (`open`/`onOpenChange`) or
 * uncontrolled (`defaultOpen`), and gives it to `<DrawerTrigger>` and
 * `<DrawerPanel>`. It renders no element. A trigger in the root opens an
 * uncontrolled drawer. Escape, the backdrop, `<DrawerClose>`, and a swipe down on
 * a touch screen close it, and focus then goes back to the trigger.
 *
 * @example
 * ```tsx
 * <Drawer>
 *   <DrawerTrigger>
 *     <Button>Open</Button>
 *   </DrawerTrigger>
 *   <DrawerPanel>
 *     <DrawerTitle>Title</DrawerTitle>
 *   </DrawerPanel>
 * </Drawer>
 * ```
 *
 * @see {@link DrawerPanel} for the surface and its props.
 */
export function Drawer(props: DrawerProps) {
	return <PanelRoot {...props} />
}

/**
 * The bottom-sheet surface of a {@link Drawer}, rendered in an `Overlay` with focus
 * trapping and backdrop dismiss. It reads the open state of the enclosing `<Drawer>`.
 * Docks full-width to the bottom edge with a rounded top, and slides up via the shared
 * bottom motion preset.
 *
 * `height` sets how much of the screen it docks over:
 *
 * - Growing to its content by default.
 * - Growing to it under Framer Motion, and up to the whole screen, with `fit`.
 * - Fixed at half or the whole of it.
 *
 * The surface follows the Surfaces setting of the reader: flat by default, glass for `'glass'`.
 * The panel has no `glass` prop, and a `<GlassProvider>` does not change it. The phone sheet
 * of a `Menu` also takes the glass of the popover that it replaces. An explicit `size`
 * opens a density scope on the panel, so descendants scale in step. Compose `<DrawerClose>`
 * and the slot family (`<DrawerHeader>`, `<DrawerTitle>`,
 * `<DrawerDescription>`, `<DrawerBody>`, `<DrawerFooter>`) within. With no `<DrawerFooter>` in
 * its children, the drawer shows a footer with the standard Close button.
 *
 * @remarks
 * On a touch screen, the panel follows a finger that swipes down, and the dim of the page
 * behind it gets lighter with it. A release closes it past half of its height, or after a
 * flick, and any other release springs it back. A body that is scrolled down scrolls first,
 * and a `FormGuard` in the panel still asks before the close.
 *
 * A registered `<DrawerTitle>` supplies `aria-labelledby` and takes precedence over the
 * `aria-label` fallback. The panel stops click propagation to keep the portal's synthetic
 * clicks off the consumer ancestors it renders under. The backdrop is a sibling, so a panel
 * click never reaches its dismiss handler anyway. The panel, its close parts, and its
 * dismissal share the open-state setter of the root. The panel stamps `data-open` while
 * it is open.
 */
export function DrawerPanel({
	size,
	height,
	handle,
	className,
	children,
	footer,
	ref,
	style,
	...props
}: DrawerPanelProps) {
	const surface = useReaderGlass()

	const { open, setOpen, paneId } = usePanelState()

	// The grip only resizes, so only a panel with a fixed height shows it. A panel grown to
	// its content (`auto` or `fit`) has no height for the grip to set.
	const hasFixedHeight = height === 'half' || height === 'full'

	const grip = handle === true && hasFixedHeight

	// The gesture is held here, by the component that owns the panel it writes to.
	// A pixel height means nothing off the screen it was set on, so it stays in
	// here: there is nothing for a consumer to hold.
	const resize = usePanelResize({
		side: 'bottom',
		open,
		getFloor: drawerFloor,
		getCeiling: drawerCeiling,
		getBody: drawerBody,
	})

	// The other half of the panel's height, and the one the panel itself decides:
	// a `fit` panel grows and shrinks into whatever it is handed. It stands down
	// for a drag, so the two never write the same property at once, and it stamps
	// its own `data-full` rather than reporting one back through a render.
	const fit = usePanelFit({
		enabled: height === 'fit',
		dragged: resize.size !== null,
		getCeiling: drawerCeiling,
		transition: k.fit,
	})

	const dimSwipeRef = useRef<DimSwipe>(null)

	// A swipe down closes the panel through the setter of the root, so a check in
	// the panel, such as a form with unsaved work, asks first.
	const { ref: swipeRef, exit } = usePanelSwipe(open, () => setOpen(false), k.swipe, dimSwipeRef)

	// The exit is a variant, because Motion reads it as the exit starts. The panel
	// renders with the props of its last open render then, before the swipe ended.
	const variants = { exit: () => exit() ?? k.motion.exit }

	// One node, and each reader of it. The gesture writes the height the reader sets,
	// the fit writes the height the content asks for, and the swipe writes the
	// position; each needs the element.
	// A consumer `ref` joins them. The gesture reads the node only while the panel
	// has a grip, as a sheet does, so a panel without one measures nothing for it.
	const panelRef = useComposedRefs(grip ? resize.ref : undefined, fit.ref, swipeRef, ref)

	const full = resize.size === null ? height === 'full' : resize.atCeiling

	const slots = k({ surface, height })

	return (
		<PanelSurface
			{...props}
			// The panel is a dialog. A `role` of the consumer does not reach it.
			role="dialog"
			motion={(reduced) => (reduced ? k.still : { ...k.motion, exit: 'exit', variants })}
			ref={panelRef}
			dimSwipeRef={dimSwipeRef}
			// The space recipe reads this anchor, so it comes after the spread (CONVENTIONS.md §3.9).
			data-slot="drawer"
			data-density={size}
			data-height={height ?? 'auto'}
			className={cn(slots.base, className)}
			// The panel eases between its `height` variants, which is right for a step
			// and wrong for a finger: eased, each frame's height becomes an animation
			// toward where the pointer already is, so the edge trails the drag and
			// carries on after it ends. An arrow key that sets the size suspends it too,
			// so a held key measures the size the reader sees rather than a box still
			// easing. The recipe suspends it off this attribute.
			data-resizing={dataAttr(resize.resizing)}
			// Named so the slots below can key off it: a handle changes the panel's
			// top inset, and the header that follows must not add its own on top.
			data-handle={dataAttr(grip)}
			// A fixed height squares its top corners where it meets the screen edge: `full`
			// at rest, and either step once a drag commits a height at the ceiling. A `fit`
			// panel stamps this attribute itself, so it is left alone here.
			data-full={hasFixedHeight ? dataAttr(full) : undefined}
			// A dragged height beats the variant's, and a `fit` panel's, which stands
			// down for as long as one is held. It is inline because it is a
			// measurement rather than a step: there is no class for "412 pixels".
			// The consumer `style` comes first, so the dragged height wins.
			style={resize.size === null ? style : { ...style, height: resize.size }}
		>
			{/* Content that moves its own height tells a `fit` panel, which then follows it. Any
			other panel gives `null`, so its content does not tell a `fit` drawer outside it. */}
			<MotionHeightContext value={height === 'fit' ? fit.host : null}>
				{grip ? (
					<DrawerHandle
						handleProps={resize.handleProps}
						splitterProps={resize.splitterProps}
						controls={paneId}
					/>
				) : null}

				<Density step={size}>
					{children}
					{footer === false ? null : (
						<DrawerDefaultFooter>
							<DrawerClose />
						</DrawerDefaultFooter>
					)}
				</Density>
			</MotionHeightContext>
		</PanelSurface>
	)
}
