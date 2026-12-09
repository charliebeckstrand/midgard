'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, FocusEvent, ReactNode } from 'react'
import { Activity, useLayoutEffect, useRef, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { useAnnounceOnAppear } from '../../hooks/a11y/use-announce-on-appear'
import type { PlaceholderVariant } from '../../recipes/kata/placeholder'
import { k } from '../../recipes/kata/reveal'
import { getTabbableElements } from '../../utilities/tabbable'
import { focusDropped } from '../focus/focus-dropped'
import { focusFromInput } from '../focus/focus-from-input'
import { MotionRoot } from '../motion'
import * as m from '../motion/motion-elements'

/** Props for {@link Reveal}. The root `<div>` takes the rest. */
export type RevealProps = Omit<ComponentProps<'div'>, 'children'> & {
	/** Shows `fallback` while `true`, and reveals `children` when it turns `false`. */
	loading: boolean
	/**
	 * Content shown while loading, such as a skeleton.
	 *
	 * The fallback does not size the box. It fills the box that `children`
	 * sets. If `children` renders nothing while loading, the box has no height
	 * and the fallback does not show. In that case, give the reveal a size
	 * through `className`, for example `size-full` in a sized parent.
	 */
	fallback: ReactNode
	/**
	 * The fill of each placeholder in `fallback`, such as `'aurora'`. The
	 * fallback layer writes it as `data-skeleton`, so each skeleton in it takes
	 * the fill with no prop of its own. A placeholder with its own `variant`
	 * keeps it.
	 * @defaultValue No mark, so each placeholder keeps its own fill.
	 */
	skeleton?: PlaceholderVariant
	/**
	 * Content revealed when loading ends. It sets the size of the box in both
	 * states. Give an inline-level child `display: block` (or `flex`). An inline
	 * child sits in a line box of the inherited `line-height`, so the box can be
	 * taller than the child. A block wrapper does not remove that line box.
	 */
	children: ReactNode
	/**
	 * Fires when the reveal crossfade has landed and the fallback is at rest.
	 *
	 * `loading` turning off is not an arrival: the fallback is still fading when it does.
	 * Use this to measure or focus the revealed content. Never fires for a return to
	 * loading, and never on mount: a reveal mounted with `loading` off plays no entrance.
	 */
	onRevealComplete?: () => void
	/**
	 * Text that the shared polite announcer speaks when loading starts, and at
	 * mount when the reveal mounts loading, for example `'Loading orders'`.
	 * Omit it when a parent owns the announcement. The root is `aria-busy`
	 * while loading with or without it.
	 */
	loadingLabel?: string
	/** Outer container class. */
	className?: string
}

// Only the fallback blurs. A blur repaints the whole layer on each frame, and
// the content layer can be any size, so the content fades with opacity alone,
// which the compositor runs without a repaint.
const FALLBACK_HIDDEN = { opacity: 0, filter: 'blur(4px)' }

// The fallback rests at `filter: none`, not `blur(0px)`. Any filter value
// other than `none` makes the layer a stacking context, a containing block for
// fixed descendants, and a backdrop root, and it keeps a compositing layer
// alive. Motion reads `none` as `blur(0px)` when the next fade starts.
const FALLBACK_VISIBLE = { opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }

const CONTENT_HIDDEN = { opacity: 0 }

const CONTENT_VISIBLE = { opacity: 1 }

const ROOT_GRID = { gridTemplate: '1fr / 1fr' } as const

// The content layer occupies the single grid cell and, as the only in-flow
// layer, is the sole thing that sizes it. The fallback is lifted out of flow
// (absolute, filling the cell) so its silhouette (whether it stands taller or
// shorter than the content) never inflates the reserved box.
//
// The layer is a block box on purpose. An inline-level child therefore sits in
// a line box of the inherited `line-height`, and a child shorter than that
// leading leaves the box taller than the child. A grid or flex layer would
// blockify the child, but it would also stretch an inline child or fit a block
// child to its content, which changes the width of the child. The child sets
// its own display instead (see `children`).
// `__tests__/browser/geometry/reveal-line-box.test.tsx` holds both cases.
const CONTENT_CELL = { gridArea: '1 / 1' } as const

const FALLBACK_CELL = { position: 'absolute', inset: 0 } as const

/**
 * A gate on a `loading` flag that crossfades from `fallback` to `children`, to
 * avoid a flash of unloaded content. The fallback fades and blurs out, and the
 * content fades in with opacity alone. The two layers stack in one grid cell.
 * The content layer sits in flow, and the fallback is lifted out of flow over
 * it. The content alone therefore sizes the cell, and the box stays put across
 * the swap.
 *
 * @remarks
 * Wraps its layers in {@link MotionRoot}, so the crossfade honors
 * `prefers-reduced-motion`. While loading, the root is `aria-busy`. Then the
 * hidden content does not read as empty to assistive technology. With
 * `loadingLabel`, the shared polite announcer also speaks the load. The
 * inactive layer is `inert` and `aria-hidden`, which keeps it out of the tab
 * order and the accessibility tree. If the layer held the focus when it
 * deactivates, the focus moves to the first tab stop of the other layer, so a
 * keyboard user does not drop to the document root. If that layer has no tab
 * stop, such as the usual skeleton, the root holds the focus as `tabIndex` -1.
 * When a layer with a tab stop activates, the root gives the focus to its
 * first tab stop. A focus that left the reveal before the change stays where
 * it is.
 *
 * Once the content is revealed and the crossfade settles, the fallback is held
 * in `<Activity mode="hidden">`. It is kept in the DOM with state preserved,
 * but `display: none`, with its effects torn down, its skeleton pulse stopped,
 * and re-rendering deferred. A reveal that mounts loaded renders no fallback
 * until `loading` first turns on, so the server markup holds the content
 * alone. The content layer, by contrast, stays live and in flow in every
 * state. With the fallback positioned absolutely over it, it is the only
 * layer that sizes the cell. The reserved box therefore matches the
 * real content's dimensions, whether or not it has loaded. The swap holds its
 * place to the pixel, no matter how the fallback's silhouette is sized. A
 * skeleton drawn a shade shorter or taller than the content it fills in for
 * shifts nothing.
 *
 * The content layer never takes a filter. The revealed content therefore gets
 * no stacking context, containing block, or backdrop root from the reveal, and
 * its fade does not repaint it.
 *
 * When several leaves load together, such as the fields of a form, give each
 * leaf its own reveal with the same `loading` value. Each reveal then keeps the
 * box of its own leaf, and the leaves reveal together. Give the skeleton the
 * same `size`, `level`, or `orientation` as its leaf. Put `loadingLabel` on one
 * reveal only, or on none when a parent announces the load. The announcer then
 * speaks the load one time.
 *
 * @example
 * ```tsx
 * <Reveal loading={pending} fallback={<ControlSkeleton />}>
 * 	<DatePicker name="visitedAt" />
 * </Reveal>
 * ```
 */
export function Reveal({
	loading,
	fallback,
	skeleton,
	children,
	onRevealComplete,
	loadingLabel,
	className,
	style,
	ref,
	tabIndex,
	...props
}: RevealProps) {
	const rootRef = useRef<HTMLDivElement>(null)

	const setRoot = useComposedRefs(rootRef, ref)

	const fallbackRef = useRef<HTMLDivElement>(null)

	const contentRef = useRef<HTMLDivElement>(null)

	// Fallback-rest latch: true once the reveal crossfade has settled, so the
	// fallback can drop into a hidden Activity. Cleared in render when `loading`
	// flips (the adjust-state-during-render form) so the fallback is live in the
	// same pass the crossfade starts; its own fade-out completion sets it again.
	// A reveal that mounts loaded starts at rest, so the server render and the
	// hydration render agree, and no render follows the mount.
	const [settled, setSettled] = useState(!loading)

	// Whether the fallback layer is in the tree. A reveal that mounts loaded
	// mounts the fallback when `loading` first turns on. Motion does not
	// animate a layer whose first mount was in a hidden Activity. A fallback
	// that mounted at rest would thus stay at the hidden target. The box would
	// then show neither layer.
	const [fallbackMounted, setFallbackMounted] = useState(loading)

	// A fallback that mounts after the reveal fades in from the hidden target.
	const [loadedAtMount] = useState(!loading)

	const [prevLoading, setPrevLoading] = useState(loading)

	if (prevLoading !== loading) {
		setPrevLoading(loading)

		setSettled(false)

		if (loading) setFallbackMounted(true)
	}

	// The element that holds the focus in either layer, tracked through the
	// bubbled focusin and focusout. A `loading` flip can drop that focus to the
	// body before the effect runs, for example when it disables the focused
	// control. The record lets the effect hand that focus to the other layer.
	// Each focusout clears the record, and the focusin that follows sets it again
	// when the focus stays in the reveal. A focus that the reader moved away,
	// also to the body, therefore stays where the reader put it.
	const lastFocused = useRef<HTMLElement | null>(null)

	const trackFocus = (event: FocusEvent<HTMLDivElement>) => {
		lastFocused.current = event.target
	}

	const forgetFocus = () => {
		lastFocused.current = null
	}

	// Whether the root holds the focus for a layer with no tab stop. The root
	// is a focus target (`tabIndex` -1) only while it holds the focus. At other
	// times, a press on a layer does not move the focus to the root.
	const [holding, setHolding] = useState(false)

	// The effect on `loading` reads the hold here. A focus on the root that
	// the reveal did not put there, such as on a root with a consumer
	// `tabIndex`, is not a hold.
	const held = useRef(false)

	useLayoutEffect(() => {
		const deactivating = loading ? contentRef.current : fallbackRef.current

		const activating = loading ? fallbackRef.current : contentRef.current

		if (!deactivating) return

		// `Node.contains(null)` is `false`, so a missing active or last-focused
		// element needs no guard of its own.
		const active = document.activeElement

		const heldFocus =
			(held.current && active === rootRef.current) ||
			deactivating.contains(active) ||
			(focusDropped() && deactivating.contains(lastFocused.current))

		const target = heldFocus ? getTabbableElements(activating)[0] : undefined

		focusFromInput(target)

		// The activating layer has no tab stop, such as the usual skeleton. The
		// root holds the focus until a layer with a tab stop activates.
		setHolding(heldFocus && !target)
	}, [loading])

	// The root takes the focus after it renders as a focus target. When the
	// root loses the focus, it is no longer a focus target. `blur` does not
	// bubble, so the listener gets the blur of the root alone. A blur of the
	// window, such as a switch of tab, also blurs the root, but the root stays
	// the active element. The root then keeps the hold.
	useLayoutEffect(() => {
		const root = rootRef.current

		if (!holding || !root) return

		const release = () => {
			if (document.activeElement !== root) setHolding(false)
		}

		root.addEventListener('blur', release)

		held.current = true

		focusFromInput(root)

		return () => {
			held.current = false

			root.removeEventListener('blur', release)
		}
	}, [holding])

	// The shared announcer speaks the label. A live region that mounts with the
	// reveal can be missed (WCAG 4.1.3).
	useAnnounceOnAppear(loadingLabel, loading, { onMount: true })

	return (
		<MotionRoot>
			<div
				ref={setRoot}
				data-slot="reveal"
				{...props}
				tabIndex={holding ? -1 : tabIndex}
				aria-busy={ariaAttr(loading)}
				className={cn('relative grid', className)}
				// The grid holds both layers in one cell, so it comes after the
				// consumer style.
				style={style ? { ...style, ...ROOT_GRID } : ROOT_GRID}
			>
				<Activity mode={!loading && settled ? 'hidden' : 'visible'}>
					{fallbackMounted && (
						<m.div
							ref={fallbackRef}
							data-skeleton={skeleton}
							// Track the focused element in each layer (focusin and focusout
							// bubble here), so the effect can tell whether the deactivating
							// layer held focus.
							onFocus={trackFocus}
							onBlur={forgetFocus}
							aria-hidden={!loading}
							// `inert` keeps the hidden layer's descendants out of the Tab
							// order and off the a11y tree, and swallows pointer events.
							inert={!loading}
							animate={loading ? FALLBACK_VISIBLE : FALLBACK_HIDDEN}
							initial={loadedAtMount ? FALLBACK_HIDDEN : false}
							transition={k.transition}
							// Rest only after the fade-out that hides the fallback lands
							// (`loading` off); the guard skips its fade-in when `loading`
							// turns on.
							onAnimationComplete={() => {
								if (loading) return

								setSettled(true)

								// The same landing the latch reads: the fallback is out, so the
								// content is what the reader is looking at.
								onRevealComplete?.()
							}}
							style={FALLBACK_CELL}
						>
							{fallback}
						</m.div>
					)}
				</Activity>
				{/* The content layer is never rested. It stays live and in flow, so
				    the grid cell always reserves the real content's size. That holds
				    behind the fallback while loading as much as after the reveal,
				    which keeps the swap free of layout shift. */}
				<m.div
					ref={contentRef}
					onFocus={trackFocus}
					onBlur={forgetFocus}
					aria-hidden={loading}
					inert={loading}
					animate={loading ? CONTENT_HIDDEN : CONTENT_VISIBLE}
					initial={false}
					transition={k.transition}
					style={CONTENT_CELL}
				>
					{children}
				</m.div>
			</div>
		</MotionRoot>
	)
}
