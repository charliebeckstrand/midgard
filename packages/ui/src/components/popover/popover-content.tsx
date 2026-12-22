'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import { FloatingSurface } from '../../primitives/floating/floating-surface'
import { useResolvedGlass } from '../../primitives/glass/context'
import * as m from '../../primitives/motion/motion-elements'
import type { scale } from '../../recipes/kata/popover'
import { k } from '../../recipes/kata/popover'
import { Box } from '../../structure/box'
import { usePopoverContext, usePopoverPosition } from './context'

/**
 * Props for {@link PopoverContent}: focus behavior (`initialFocus`/`modal`), `size`,
 * and the accessible name. The animated `<div>` of the panel takes the rest,
 * except the keys that Motion gives a meaning of its own. The `className` goes
 * on the padded box inside it.
 */
export type PopoverContentProps = Omit<
	ComponentProps<'div'>,
	'children' | 'autoFocus' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
> & {
	/**
	 * Moves initial focus into the panel on open. A focus that is already in the
	 * panel stays, such as the focus of a field with `autoFocus`. `true` focuses
	 * the panel. A function gives the element in the panel that takes the focus,
	 * such as a search field, and the panel takes it when the function gives
	 * `null`. A `modal` panel takes the focus by default, because its trap holds
	 * only a focus that is in it.
	 * @defaultValue modal
	 */
	initialFocus?: boolean | ((panel: HTMLElement) => HTMLElement | null)
	/**
	 * Traps focus inside the panel while open (`FloatingFocusManager`): Tab
	 * cycles within it and focus returns to the trigger on close. For panels
	 * that own a complete keyboard surface, e.g. the calendar's month/year
	 * picker.
	 * @defaultValue false
	 */
	modal?: boolean
	/**
	 * Opts the surface into the translucent glass chrome, as the panel family
	 * does. An ambient `<GlassProvider>` already turns it on; this is the
	 * per-surface opt-in for a tree that has none. Set `false` to keep the flat
	 * surface inside a `<GlassProvider>`.
	 *
	 * @defaultValue `false`, or the flag of the enclosing `<GlassProvider>`.
	 */
	glass?: boolean
	/**
	 * The density step of the panel and its content. Omit it to take the step
	 * of the nearest density scope of the trigger, which the portal carries. A
	 * step makes the panel a density scope.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * Accessible name for the surface. When provided (or `aria-labelledby`), the
	 * content renders as a **non-modal** `role="dialog"` without `aria-modal`;
	 * focus is not trapped. Omit both to render it as an unlabeled generic
	 * surface, and the trigger then omits `aria-haspopup`.
	 */
	'aria-label'?: string
	children: ReactNode
}

/**
 * The floating surface. Non-modal by default: a non-modal focus manager puts
 * the panel in the tab order right after the trigger. Tab goes from the
 * trigger into the panel and from the panel on into the page, an outside
 * press dismisses it, and focus returns to the trigger on close. `initialFocus` moves initial focus into the panel on
 * open; `modal` traps focus inside it. Use `Dialog` for page-level modal
 * content. The panel stamps `data-open` while it is open.
 */
export function PopoverContent({
	className,
	modal = false,
	initialFocus = modal,
	size,
	glass: glassProp,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	children,
	ref,
	...props
}: PopoverContentProps) {
	const { open, panelId, setDialog, setFloating, getReference, getFloatingProps } =
		usePopoverContext()

	const dialog = Boolean(ariaLabel || ariaLabelledby)

	// The trigger reads the role through the context, so its `aria-haspopup`
	// names a dialog only when the panel is one.
	useLayoutEffect(() => {
		setDialog(dialog)

		return () => setDialog(true)
	}, [dialog, setDialog])

	const { floatingStyles, floatingContext } = usePopoverPosition()

	// The arrival focus reads the node, so a consumer `ref` joins it.
	const contentRef = useRef<HTMLDivElement | null>(null)

	const setPanel = useComposedRefs(contentRef, ref)

	const glass = useResolvedGlass(glassProp) === 'glass'

	const slots = k({ surface: glass ? 'glass' : 'flat' })

	// The surface calls it after the commit that attaches the panel, so the ref
	// holds the node.
	const target = typeof initialFocus === 'function' ? initialFocus : undefined

	const arrival = initialFocus
		? () => {
				const panel = contentRef.current

				return (panel && target?.(panel)) ?? panel
			}
		: undefined

	return (
		<FloatingSurface
			open={open}
			density={size}
			setFloating={setFloating}
			reference={getReference}
			floatingStyles={floatingStyles}
			getFloatingProps={getFloatingProps}
			// Mounted for every panel, so `modal` changes only the trap. A non-modal
			// manager makes the portal draw its tab-order guards: Tab goes from the
			// trigger into the panel and from the panel on to the next element after
			// the trigger.
			focus={{ context: floatingContext, mode: modal ? 'modal' : 'tab-order' }}
			initialFocus={arrival}
		>
			<m.div
				data-slot="popover-content"
				{...props}
				{...k.motion}
				ref={setPanel}
				id={panelId}
				tabIndex={initialFocus === false ? undefined : -1}
				role={dialog ? 'dialog' : undefined}
				aria-label={ariaLabel}
				aria-labelledby={ariaLabelledby}
				data-open={dataAttr(open)}
				// Half the glass marker; the `group/glass` class of the glass content is
				// the other half. See `onGlass` in `recipes/kiso/iro/ramp.ts`.
				data-glass={dataAttr(glass)}
				className={slots.content}
			>
				<Box
					bg={glass ? 'none' : 'popover'}
					radius="lg"
					outline={glass || undefined}
					className={cn(slots.body, className)}
				>
					{children}
				</Box>
			</m.div>
		</FloatingSurface>
	)
}
