'use client'

import {
	LayoutGroup,
	type MotionStyle,
	PresenceContext,
	useComposedRefs,
	visualElementStore,
} from 'motion/react'
import { type ComponentProps, type ReactNode, useId } from 'react'
import { cn } from '../../core/cn'
import { createContext } from '../../core/create-context'
import { k } from '../../recipes/kata/active-indicator'
import type { Orientation } from '../../types/orientation'
import { ReducedMotion } from '../reduced-motion'
import * as m from '../reduced-motion/reduced-motion-elements'

// Default indicator corner radius (px). Kept inline (not a Tailwind class) so
// Motion's layout projection can apply inverse-scale correction to it during
// the shared-element morph.
const INDICATOR_RADIUS = 8

/** The leading translate of a Motion projection transform, with no depth. */
const TRANSLATE_3D = /^translate3d\(([^,]+), ([^,]+), 0px\)/

/**
 * The transform template of the marker: it writes the translate of the morph as
 * a 2D `translate()`.
 *
 * Motion writes the translate of a layout projection as `translate3d()`, also
 * with no depth. WebKit gives an element with a 3D transform function a
 * compositing layer of its own. The marker then has a layer for the duration of
 * the morph and none at rest. The label of the item paints above the marker in
 * the page, but iOS Safari painted the label below the layer of the marker. The
 * label went out of view under the marker for the morph and came back at rest.
 * With a 2D translate, the marker paints in the layer of its item, in the order
 * of the page, so the label stays above it.
 *
 * Motion calls the template with an empty transform to reset the marker, so an
 * empty transform becomes `none`, as Motion writes it with no template.
 */
function flatTransform(_values: unknown, generated: string) {
	return generated === '' ? 'none' : generated.replace(TRANSLATE_3D, 'translate($1, $2)')
}

/**
 * The ref of the marker: it removes the snapshot that the projection node of
 * the marker kept from its own unmount, and keeps the snapshot that it took
 * over from the marker that it replaces.
 *
 * Motion measures a node with a `layoutId` when the node unmounts, so that the
 * next marker of the group can morph from that box. A hidden `<Activity>`
 * detaches the marker but keeps its node, so the node keeps the box. Motion
 * measures the box in the commit that hides the marker, before that commit
 * sets the final layout. For example, the view that becomes visible can be
 * above the marker in the page at that time. When the `<Activity>` shows the
 * marker again, Motion morphs from that box, and the marker slides in from
 * another position. A marker that mounts morphs only from the marker that it
 * replaces (`resumeFrom`), never from a box of its own.
 *
 * Motion calls this ref after it mounts the node. On a usual mount, the stack
 * of the `layoutId` gives the node the snapshot of the marker that it replaces
 * (`resumeFrom`). The morph reads the box of that snapshot, and also its
 * values, such as the corner radius. Without them, the radius starts at zero,
 * so the marker has square corners at the start of the morph. Thus the ref
 * keeps that snapshot.
 */
function dropOwnSnapshot(marker: HTMLSpanElement | null) {
	if (marker === null) return

	const projection = visualElementStore.get(marker)?.projection

	if (projection && projection.snapshot !== projection.resumeFrom?.snapshot) {
		projection.snapshot = undefined
	}
}

/**
 * The morph scope that an `ActiveIndicatorScope` opens: the `LayoutGroup`
 * `layoutId`, and the axis of the morph. `undefined` outside a scope, so the
 * marker falls back to the global `'current-indicator'` id.
 *
 * @internal
 */
type ActiveIndicatorScopeValue = {
	layoutId: string
	/** The axis of the morph: `'x'` or `'y'`, or `undefined` for the two axes. */
	axis: 'x' | 'y' | undefined
}

const [ActiveIndicatorScopeContext, useActiveIndicatorScope] = createContext<
	ActiveIndicatorScopeValue | undefined
>('ActiveIndicatorScope', { default: undefined })

/** Props for {@link ActiveIndicatorScope}: the group whose indicators share one morph. @internal */
export type ActiveIndicatorScopeProps = {
	/** The nav or tab group. */
	children: ReactNode
	/**
	 * The axis of the items of the group. The marker morphs only along this
	 * axis. Give it only when each item of the group has the same box on the
	 * other axis, such as a row of tabs. Then a morph on the other axis can only
	 * come from a move of the group itself.
	 *
	 * Motion morphs the marker between two boxes in the page. A container can
	 * move the group while the marker switches, such as a panel that takes its
	 * height from its content. Motion then adds that move to the morph, and the
	 * marker slides across the axis of the group. With an orientation, Motion
	 * keeps the other axis of the morph at the box of the new marker. The marker
	 * thus stays on the line of its items.
	 *
	 * @defaultValue `undefined`: the marker morphs on the two axes.
	 */
	orientation?: Orientation
}

/**
 * Scopes active indicators to a single nav / tab group, wrapping children in a
 * Motion `LayoutGroup`. Descendant {@link ActiveIndicator}s then morph against
 * each other rather than against indicators in sibling groups.
 *
 * @remarks Wraps the group in {@link ReducedMotion}, so under reduced motion the
 * indicator moves to the new item with no morph. With an `orientation`, the
 * marker morphs only along the axis of the group. A move of the group then does
 * not slide the marker off the line of its items. The root loads layout
 * projection, which the morph needs. Until it arrives, the indicator moves with
 * no morph.
 * @see {@link useActiveIndicatorScope}
 *
 * @internal
 */
export function ActiveIndicatorScope({ children, orientation }: ActiveIndicatorScopeProps) {
	const layoutId = `current-indicator-${useId()}`

	const axis = orientation && (orientation === 'horizontal' ? 'x' : 'y')

	return (
		<ActiveIndicatorScopeContext value={{ layoutId, axis }}>
			<ReducedMotion layout>
				<LayoutGroup id={layoutId}>{children}</LayoutGroup>
			</ReducedMotion>
		</ActiveIndicatorScopeContext>
	)
}

/**
 * Props for {@link ActiveIndicator}. The marker `<m.span>` takes the rest,
 * except `children` and the keys that Motion gives its own meaning (as in
 * `CurrentContent`).
 *
 * @internal
 */
export type ActiveIndicatorProps = Omit<
	ComponentProps<'span'>,
	'children' | 'style' | 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
> & {
	/**
	 * The inline style of the marker. A `borderRadius` here replaces the default radius.
	 * A Motion style, so the morph can correct the radius as it scales.
	 */
	style?: MotionStyle
}

/**
 * Visual marker that morphs between sibling items via Motion's shared-element
 * transition. Resolves its morph-scope id from the nearest
 * {@link ActiveIndicatorScope}, falling back to the global `'current-indicator'`.
 *
 * @remarks Decorative (`pointer-events-none`): it paints behind the item and
 * never intercepts presses. Defaults to an `8px` corner radius, set inline so
 * Motion's layout projection can inverse-scale it mid-morph. The morph moves it
 * with a 2D transform. Thus it gets no compositing layer in WebKit, and the
 * label of the item stays above it in each frame. A marker that a hidden
 * `<Activity>` shows again paints at its item at once, with no morph.
 * The exit of an `AnimatePresence` above the marker, such as the close of a
 * drawer, does not morph it: the marker stays on its item.
 * @see {@link ActiveIndicatorScope}
 *
 * @internal
 */
export function ActiveIndicator({ className, style, ref, ...props }: ActiveIndicatorProps) {
	const scope = useActiveIndicatorScope()

	const setMarker = useComposedRefs(ref, dropOwnSnapshot)

	const layoutId = scope?.layoutId ?? 'current-indicator'

	// Unique per instance, stable across renders. With `layoutDependency`
	// constant, external reflow does not animate the indicator.
	const instanceId = useId()

	// The marker does not take part in the presence of an `AnimatePresence`
	// above it, such as the overlay of a drawer or the panel of a collapse.
	// Motion measures a layout node when its presence changes, and morphs it
	// from the box before the change to the box after it. When the exit of the
	// ancestor starts to move the marker before Motion measures, as in iOS
	// Safari, the marker then slides across its item for the exit. Out of the
	// presence, the marker moves with its item, and it morphs only to another
	// marker of its group.
	return (
		<PresenceContext value={null}>
			<ReducedMotion layout>
				<m.span
					data-slot="active-indicator"
					{...props}
					ref={setMarker}
					// The axis of the morph. A `layoutId` alone morphs on the two axes.
					layout={scope?.axis}
					layoutId={layoutId}
					layoutDependency={instanceId}
					className={cn('pointer-events-none absolute inset-0', k().base, className)}
					// Motion's layout projection applies inverse-scale correction to inline
					// `borderRadius` during the shared-element transition.
					style={{ borderRadius: INDICATOR_RADIUS, ...style }}
					transformTemplate={flatTransform}
					transition={k.spring}
				/>
			</ReducedMotion>
		</PresenceContext>
	)
}
