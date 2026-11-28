'use client'

import {
	Activity,
	type ComponentProps,
	type FocusEvent,
	type ReactNode,
	useLayoutEffect,
	useRef,
	useState,
} from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { useAnnounceOnAppear } from '../../hooks/a11y/use-announce-on-appear'
import { k } from '../../recipes/kata/ready-reveal'
import { FOCUSABLE_SELECTOR } from '../../utilities/focusable-selector'
import { focusFromInput } from '../../utilities/last-input'
import { ReducedMotion } from '../reduced-motion'
import * as m from '../reduced-motion/reduced-motion-elements'

/** Props for {@link ReadyReveal}. The root `<div>` takes the rest. */
export type ReadyRevealProps = Omit<ComponentProps<'div'>, 'children' | 'placeholder'> & {
	/** Reveals `children`. While `false`, the reveal shows `placeholder`. */
	ready: boolean
	/**
	 * Content shown while not ready.
	 *
	 * The placeholder does not size the box. It fills the box that `children`
	 * sets. If `children` renders nothing while not ready, the box has no height
	 * and the placeholder does not show. In that case, give the reveal a size
	 * through `className`, for example `size-full` in a sized parent.
	 */
	placeholder: ReactNode
	/** Content revealed once ready. It sets the size of the box in both states. */
	children: ReactNode
	/**
	 * Fires when the reveal crossfade has landed and the placeholder is at rest.
	 *
	 * `ready` flipping is not an arrival: the placeholder is still fading when it does.
	 * Use this to measure or focus the revealed content. Never fires for the return to
	 * unready, and never on mount: a reveal mounted already ready plays no entrance.
	 */
	onReadyComplete?: () => void
	/**
	 * Text that the shared polite announcer speaks when the reveal goes unready,
	 * and at mount when the reveal mounts unready, for example
	 * `'Loading orders'`. Omit it when a parent owns the announcement. The root
	 * is `aria-busy` while not ready with or without it.
	 */
	loadingLabel?: string
	/** Outer container class. */
	className?: string
}

// Only the placeholder blurs. A blur repaints the whole layer on each frame, and
// the content layer can be any size, so the content fades with opacity alone,
// which the compositor runs without a repaint.
const PLACEHOLDER_HIDDEN = { opacity: 0, filter: 'blur(4px)' }

// The placeholder rests at `filter: none`, not `blur(0px)`. Any filter value
// other than `none` makes the layer a stacking context, a containing block for
// fixed descendants, and a backdrop root, and it keeps a compositing layer
// alive. Motion reads `none` as `blur(0px)` when the next fade starts.
const PLACEHOLDER_VISIBLE = { opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }

const CONTENT_HIDDEN = { opacity: 0 }

const CONTENT_VISIBLE = { opacity: 1 }

const ROOT_GRID = { gridTemplate: '1fr / 1fr' } as const

// The content layer occupies the single grid cell and, as the only in-flow
// layer, is the sole thing that sizes it. The placeholder is lifted out of flow
// (absolute, filling the cell) so its silhouette (whether it stands taller or
// shorter than the content) never inflates the reserved box.
//
// Known limitation: that layer is a block box, so an *inline-level* child sits
// in a line box sized by the inherited `line-height` rather than by the child.
// A control shorter than the inherited leading therefore reserves more than it
// occupies and sits on the line box's baseline inside it: visible as a couple
// of pixels of vertical misalignment against a taller sibling, which is what
// `apps/tms/.../review/review-bar.tsx` makes its controls block-level
// to avoid. Blockifying this layer would fix it for every consumer. That is a
// change to the primitive that nobody has made yet. It is not a rule for each
// caller to find again. See `__tests__/browser/geometry/ready-reveal-line-box.test.tsx`.
const CONTENT_CELL = { gridArea: '1 / 1' } as const

const PLACEHOLDER_CELL = { position: 'absolute', inset: 0 } as const

/**
 * A gate on a `ready` flag that crossfades from `placeholder` to `children`, to
 * avoid a flash of unready content. The placeholder fades and blurs out, and
 * the content fades in with opacity alone. The two layers stack in one grid
 * cell. The content layer sits in flow, and the placeholder is lifted out of
 * flow over it. The content alone therefore sizes the cell, and the box stays
 * put across the swap.
 *
 * @remarks
 * Wraps its layers in {@link ReducedMotion}, so the crossfade honors
 * `prefers-reduced-motion`. While not ready, the root is `aria-busy`. Then the
 * hidden content does not read as empty to assistive technology. With
 * `loadingLabel`, the shared polite announcer also speaks the load. The
 * inactive layer is `inert` and `aria-hidden`, which keeps it out of the tab order and accessibility tree. If it held focus
 * when it deactivates, focus moves to the revealed layer, so keyboard users
 * aren't dropped to the document root.
 *
 * Once the content is revealed and the crossfade settles, the placeholder is
 * held in `<Activity mode="hidden">`. It is kept in the DOM with state
 * preserved, but `display: none`, with its effects torn down, its skeleton pulse
 * stopped, and re-rendering deferred. The content layer, by contrast, stays live
 * and in flow in every state. With the placeholder positioned absolutely over
 * it, it is the only layer that sizes the cell. The reserved box therefore
 * matches the real content's dimensions, whether or not it has resolved. The
 * swap holds its place to the pixel, no matter how the placeholder's silhouette
 * is sized. A skeleton drawn a shade shorter or taller than the content it fills
 * in for shifts nothing.
 *
 * The content layer never takes a filter. The revealed content therefore gets
 * no stacking context, containing block, or backdrop root from the reveal, and
 * its fade does not repaint it.
 *
 * When several leaves load together, such as the fields of a form, give each
 * leaf its own reveal with the same `ready` value. Each reveal then keeps the
 * box of its own leaf, and the leaves reveal together. Give the skeleton the
 * same `size`, `level`, or `orientation` as its leaf. Put `loadingLabel` on one
 * reveal only, or on none when a parent announces the load. The announcer then
 * speaks the load one time.
 */
export function ReadyReveal({
	ready,
	placeholder,
	children,
	onReadyComplete,
	loadingLabel,
	className,
	style,
	...props
}: ReadyRevealProps) {
	const placeholderRef = useRef<HTMLDivElement>(null)

	const contentRef = useRef<HTMLDivElement>(null)

	// Placeholder-rest latch: true once the reveal crossfade has settled, so the
	// placeholder can drop into a hidden Activity. Cleared in render when `ready`
	// flips (the adjust-state-during-render form) so the placeholder is live in
	// the same pass the crossfade starts; its own fade-out completion sets it
	// again. Starts false, so the placeholder layer mounts once, even when the
	// reveal mounts already ready. The mount effect below then rests it.
	const [settled, setSettled] = useState(false)

	const [prevReady, setPrevReady] = useState(ready)

	if (prevReady !== ready) {
		setPrevReady(ready)

		setSettled(false)
	}

	// A reveal mounted already ready plays no entrance (`initial={false}`), so no
	// fade-out lands to rest the placeholder. Rest it here, before the first
	// paint. The placeholder layer must mount before it rests: Motion does not
	// animate a layer whose first mount comes after it left a hidden Activity.
	// Such a placeholder stays at the hidden target when `ready` clears, and the
	// box shows neither layer. A later `ready` flip rests through the fade-out
	// completion, so this reads `ready` at mount.
	const [readyAtMount] = useState(ready)

	useLayoutEffect(() => {
		if (readyAtMount) setSettled(true)
	}, [readyAtMount])

	// The last element focused within either layer, tracked via bubbled focusin.
	// When a `ready` flip sends a focused layer `inert`, the browser drops its
	// focus to <body>; this lets the effect hand focus to the revealed layer
	// instead, but only when the deactivating layer actually held it, never when
	// focus has since moved elsewhere on the page.
	const lastFocused = useRef<HTMLElement | null>(null)

	const trackFocus = (event: FocusEvent<HTMLDivElement>) => {
		lastFocused.current = event.target
	}

	useLayoutEffect(() => {
		const deactivating = ready ? placeholderRef.current : contentRef.current

		const activating = ready ? contentRef.current : placeholderRef.current

		if (!deactivating) return

		// `Node.contains(null)` is `false`, so a missing active or last-focused
		// element needs no guard of its own.
		const active = document.activeElement

		const heldFocus =
			deactivating.contains(active) ||
			(active === document.body && deactivating.contains(lastFocused.current))

		if (!heldFocus) return

		focusFromInput(activating?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR))
	}, [ready])

	// The shared announcer speaks the label. A live region that mounts with the
	// reveal can be missed (WCAG 4.1.3).
	useAnnounceOnAppear(loadingLabel, !ready, { onMount: true })

	return (
		<ReducedMotion>
			<div
				data-slot="ready-reveal"
				{...props}
				aria-busy={ariaAttr(!ready)}
				className={cn('relative grid', className)}
				// The grid holds both layers in one cell, so it comes after the
				// consumer style.
				style={style ? { ...style, ...ROOT_GRID } : ROOT_GRID}
			>
				<Activity mode={ready && settled ? 'hidden' : 'visible'}>
					<m.div
						ref={placeholderRef}
						// Track the last focused element in each layer (focusin bubbles
						// here), so the effect can tell whether the deactivating layer
						// held focus.
						onFocus={trackFocus}
						aria-hidden={ready}
						// `inert` keeps the hidden layer's descendants out of the Tab
						// order and off the a11y tree, and swallows pointer events.
						inert={ready}
						animate={ready ? PLACEHOLDER_HIDDEN : PLACEHOLDER_VISIBLE}
						initial={false}
						transition={k.transition}
						// Rest only after the fade-out that hides the placeholder lands
						// (`ready`); the guard skips its fade-in when `ready` clears.
						onAnimationComplete={() => {
							if (!ready) return

							setSettled(true)

							// The same landing the latch reads: the placeholder is out, so the
							// content is what the reader is looking at.
							onReadyComplete?.()
						}}
						style={PLACEHOLDER_CELL}
					>
						{placeholder}
					</m.div>
				</Activity>
				{/* The content layer is never rested. It stays live and in flow, so
				    the grid cell always reserves the real content's size. That holds
				    behind the placeholder while loading as much as after the reveal,
				    which keeps the swap free of layout shift. */}
				<m.div
					ref={contentRef}
					onFocus={trackFocus}
					aria-hidden={!ready}
					inert={!ready}
					animate={ready ? CONTENT_VISIBLE : CONTENT_HIDDEN}
					initial={false}
					transition={k.transition}
					style={CONTENT_CELL}
				>
					{children}
				</m.div>
			</div>
		</ReducedMotion>
	)
}
