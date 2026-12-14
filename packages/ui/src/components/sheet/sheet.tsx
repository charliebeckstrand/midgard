'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { useIsRtl } from '../../hooks/use-is-rtl'
import type { PanelSide } from '../../hooks/use-panel-resize'
import { panelAxis, usePanelResize } from '../../hooks/use-panel-resize'
import { useReaderGlass } from '../../primitives/glass/context'
import { usePanelState } from '../../primitives/panel/context'
import type { PanelRootProps } from '../../primitives/panel/panel-root'
import { PanelRoot } from '../../primitives/panel/panel-root'
import { PanelSurface } from '../../primitives/panel/panel-surface'
import type { PanelOverlayProps } from '../../primitives/panel/types'
import type { SheetPanelVariants } from '../../recipes/kata/sheet'
import { k } from '../../recipes/kata/sheet'
import type { Responsive } from '../../utilities/responsive'
import { adaptive } from '../../utilities/responsive'
import { sheetBody, sheetCeiling, sheetFloor } from './sheet-floor'
import { SheetHandle } from './sheet-handle'
import { SheetClose, SheetDefaultFooter } from './slots'

/** How a {@link SheetPanel} meets the screen: `flush` against its edges, or `floating` in from them. */
export type SheetLayout = 'flush' | 'floating'

/** The default `layout` of a {@link SheetPanel}: flush on a compact viewport, floating from medium. */
export const SHEET_LAYOUT = adaptive({
	compact: 'flush',
	medium: 'floating',
}) satisfies Responsive<SheetLayout>

/** Props for {@link Sheet}: the open state, controlled or uncontrolled. */
export type SheetProps = PanelRootProps

/**
 * Props for {@link SheetPanel}: portal `container`, focus, modality, and panel `side`/`width` variants.
 * The animated panel `<div>` takes the rest, except the keys that Motion gives
 * a meaning of its own. The panel sets its `id` and its ARIA wiring after the rest.
 */
export type SheetPanelProps = Omit<SheetPanelVariants, 'surface' | 'width' | 'side'> &
	PanelOverlayProps &
	Omit<
		ComponentProps<'div'>,
		'children' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
	> & {
		/**
		 * The edge the panel is docked to and slides in from.
		 *
		 * `start` and `end` follow the reading direction. In a right-to-left page,
		 * `start` is the right edge and `end` is the left edge. Use them for a panel
		 * that belongs to the reading order, such as navigation. `left`, `right`,
		 * `top`, and `bottom` are physical edges and do not change.
		 *
		 * The CSS resolves `start` and `end`, so the server markup docks and
		 * slides on the correct edge. Only a drag of the `handle` reads the
		 * direction in script, from `container`, or from the root element when
		 * the sheet portals to the body.
		 * @defaultValue 'right'
		 */
		side?: SheetPanelVariants['side']
		/**
		 * How the panel meets the screen. A `flush` panel meets the screen edges
		 * with square corners. A `floating` panel on each side stands 1rem in from
		 * each edge, and rounds its corners. At the top and the bottom edge, it
		 * also keeps clear of the notch and the home indicator. A per-breakpoint
		 * map sets the layout from each breakpoint, mobile-first. A single value
		 * sets it at each width.
		 * @defaultValue {@link SHEET_LAYOUT}
		 */
		layout?: Responsive<SheetLayout>
		/**
		 * How wide the panel opens.
		 *
		 * The named steps are max-widths: the panel fills the screen on a phone and
		 * caps at the named width from `sm` up.
		 *
		 * `fit` takes the width of what it holds instead, capped at the screen less
		 * the inset the panel floats on. A `flush` panel (`layout`) fills the screen
		 * at each width. Pass it for a panel built around its content
		 * rather than a step chosen for it. A table whose columns decide how much room
		 * they need is one. What is inside has to be able to state a width of its own.
		 * A child that fills its container instead (`<Grid>` by default) leaves the
		 * two measuring each other. Pair this with that child's own fit (see
		 * {@link GridDataProps.width}).
		 *
		 * It settles rather than travels, unlike the drawer's `fit` height. A panel
		 * docked across the screen is navigated within and swaps what it holds. This
		 * one is built around content that has a width and keeps it. A width that
		 * does move (a grid re-measuring as wider rows page in) arrives in one step.
		 *
		 * Only on the sides a width is docked across (`right`, `left`). A `top` or
		 * `bottom` sheet spans the screen, less its insets when it floats, so no
		 * width applies to it.
		 * @defaultValue 'md'
		 */
		width?: SheetPanelVariants['width']
		/**
		 * Gives the panel a drag handle. The reader can then resize it past the `width`
		 * scale.
		 *
		 * The drag sets the width directly rather than stepping between the `width`
		 * variants. The reader is deciding how much of the screen the panel gets, and
		 * the answer is wherever they let go. `width` still states where it
		 * opens, and a closed panel forgets what it was dragged to. The handle does
		 * not close the panel. While a pointer drags, `Escape` and the context menu
		 * of a mouse cancel the drag. The panel then goes back to its size before
		 * the press, and stays open.
		 *
		 * @defaultValue false
		 */
		handle?: boolean
		/**
		 * Fires when the panel has finished arriving: it is in from its edge, at rest, and
		 * covering whatever it covers.
		 *
		 * The counterpart to `onOpenChange`, which reports the state being *asked for*: this
		 * one reports it having *landed*. Use it for anything that has to hold until
		 * the panel is actually up. That covers measuring it, or starting work that
		 * must not compete with the slide. It beats guessing at the slide with a
		 * matching delay.
		 *
		 * Deliberately named for the open, not for the animation. It reports from whichever
		 * `side` preset ran. A slide the user's reduced-motion preference collapses still
		 * resolves, and so still reports.
		 *
		 * Once per arrival, and never for a close.
		 *
		 * @see {@link DrawerPanelProps.onOpenComplete} for the same contract on the sibling panel.
		 */
		onOpenComplete?: () => void
		/**
		 * Fires when the panel has finished leaving: its exit is done and it is out of the
		 * page. Once per close, and never for an open.
		 *
		 * @see {@link DrawerPanelProps.onCloseComplete} for the same contract on the sibling panel.
		 */
		onCloseComplete?: () => void
		children: ReactNode
		/**
		 * The content of the footer row that the sheet shows when no `SheetFooter`
		 * is in its children. A `SheetFooter` child replaces it. Set `null` to show
		 * no footer row.
		 *
		 * @defaultValue `<SheetClose />`, the standard Close button.
		 */
		footer?: ReactNode
		/**
		 * Accessible name for sheets without a visible `SheetTitle`. Ignored once a
		 * `SheetTitle` registers.
		 */
		'aria-label'?: string
	}

/**
 * A panel that slides in from an edge of the screen when its trigger opens it.
 * It holds the open state, controlled (`open`/`onOpenChange`) or uncontrolled
 * (`defaultOpen`), and gives it to `<SheetTrigger>` and `<SheetPanel>`. It
 * renders no element. A trigger in the root opens an uncontrolled sheet.
 * Escape, the backdrop, and `<SheetClose>` close it, and focus then goes back
 * to the trigger.
 *
 * @example
 * ```tsx
 * <Sheet>
 *   <SheetTrigger>
 *     <Button>Open</Button>
 *   </SheetTrigger>
 *   <SheetPanel>
 *     <SheetTitle>Title</SheetTitle>
 *   </SheetPanel>
 * </Sheet>
 * ```
 *
 * @see {@link SheetPanel} for the surface and its props.
 */
export function Sheet(props: SheetProps) {
	return <PanelRoot {...props} />
}

/**
 * The edge-anchored surface of a {@link Sheet}, sliding in from `side` (default
 * `'right'`). It reads the open state of the enclosing `<Sheet>`. Portals to
 * `document.body` by default, or scopes to a `container` with absolute
 * positioning and no scroll lock. The surface follows the Surfaces
 * setting of the reader: flat by default, glass for `'glass'`. The panel has no
 * `glass` prop, and a `<GlassProvider>` does not change it. Compose `<SheetClose>` and the slot family
 * (`<SheetHeader>`, `<SheetTitle>`, `<SheetDescription>`, `<SheetBody>`,
 * `<SheetFooter>`) within. With no `<SheetFooter>` in its children, the sheet
 * shows a footer with the standard Close button.
 *
 * @remarks
 * A registered `<SheetTitle>` supplies `aria-labelledby` and takes precedence
 * over the `aria-label` fallback. Modal sheets (the default) trap focus, lock
 * body scroll, and render a blocking backdrop. `modal={false}` keeps the page
 * interactive and disables the full-viewport wrapper's pointer events, so only
 * the panel captures them. The panel stops click propagation to keep the
 * portal's synthetic clicks off the consumer ancestors it renders under. The
 * backdrop is a sibling, so a panel click never reaches its dismiss handler
 * anyway. The panel, its close parts, and its dismissal share the open-state
 * setter of the root. The panel stamps `data-open` while it is open.
 */
export function SheetPanel({
	side = 'right',
	layout = SHEET_LAYOUT,
	width,
	handle,
	className,
	children,
	footer,
	container,
	ref,
	style,
	...props
}: SheetPanelProps) {
	const surface = useReaderGlass()

	const rtl = useIsRtl(container)

	// The physical edge, for the math of a drag only. The recipe and the slide
	// key on `side`, so the CSS resolves a logical side in both renders.
	const edge = physicalSide(side, rtl)

	const { open, paneId } = usePanelState()

	// The dimension this side is docked across, which is the one the gesture moves
	// and the one the cap is measured on.
	const axis = panelAxis(edge)

	// A pixel width means nothing off the screen it was set on, so it stays in
	// the panel's own state and reaches nowhere: nothing outside the sheet needs
	// to hold one.
	const resize = usePanelResize({
		side: edge,
		open,
		getFloor: (panel, size) => sheetFloor(panel, size, axis),
		getCeiling: (panel, viewport) => sheetCeiling(panel, viewport, axis),
		getBody: sheetBody,
	})

	// The gesture reads the node only while the panel has a handle. A consumer
	// `ref` joins it.
	const panelRef = useComposedRefs(handle ? resize.ref : undefined, ref)

	const sized = handle && (resize.resizing || resize.size !== null)

	const slots = k({ side, width, surface, layout })

	return (
		<PanelSurface
			{...props}
			// The panel is a dialog. A `role` of the consumer does not reach it.
			role="dialog"
			container={container}
			motion={(reduced) => (reduced ? k.still : k.motion)[side]}
			// The space recipe reads this anchor, so it comes after the spread (CONVENTIONS.md §3.9).
			data-slot="sheet"
			ref={panelRef}
			// A dragged size beats the variant's, and it is inline because it is a
			// measurement rather than a step on the scale. On the axis the panel is
			// docked across, which for a sheet along the top or the bottom is its
			// height: the gesture writes that axis, so a `width` here would state a
			// number the drag never took.
			//
			// The cap goes with it, for the whole gesture and not only once a size
			// lands: the `width` variant is a max-width, so leaving it in place would
			// clamp the panel at its opening width while the drag went on reporting
			// numbers past it. Cleared before the first move, because `resizing` is
			// set on the press and the pointer moves after the render. The consumer
			// `style` comes first, so the dragged size wins.
			style={sized ? { ...style, [axis]: resize.size ?? undefined, maxWidth: 'none' } : style}
			className={cn(slots.base, className)}
		>
			{handle ? (
				<SheetHandle
					handleProps={resize.handleProps}
					splitterProps={resize.splitterProps}
					controls={paneId}
					side={side}
					axis={axis}
				/>
			) : null}

			{children}
			<SheetDefaultFooter>{footer === undefined ? <SheetClose /> : footer}</SheetDefaultFooter>
		</PanelSurface>
	)
}

/** The physical edge of a {@link SheetPanelProps.side}: `start` and `end` resolve against `rtl`. */
function physicalSide(side: NonNullable<SheetPanelProps['side']>, rtl: boolean): PanelSide {
	if (side === 'start') return rtl ? 'right' : 'left'

	if (side === 'end') return rtl ? 'left' : 'right'

	return side
}
