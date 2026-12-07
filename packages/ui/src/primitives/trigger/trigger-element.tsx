'use client'

import { useComposedRefs } from 'motion/react'
import {
	cloneElement,
	Fragment,
	isValidElement,
	type MouseEventHandler,
	type ReactElement,
	type ReactNode,
	type Ref,
	type SyntheticEvent,
} from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { keepFocusOnPress } from '../focus/focus-press'

/**
 * A single element child that a trigger clones. Its own `ref` (React 19 ref as
 * a prop) merges with the ref of the trigger.
 *
 * @internal
 */
export type TriggerChildElement = ReactElement<
	Record<string, unknown> & {
		className?: string
		'data-slot'?: string
		id?: string
		ref?: Ref<HTMLElement>
	}
>

/**
 * Gives the child of a trigger as an element to clone, or `null` when the
 * trigger must render its own element around the children.
 *
 * A Fragment gives `null`. A Fragment renders no host element, so a clone of
 * it cannot hold the props and the ref of the trigger.
 *
 * @internal
 */
export function triggerChild(children: ReactNode): TriggerChildElement | null {
	if (!isValidElement(children) || children.type === Fragment) return null

	return children as TriggerChildElement
}

/**
 * The props of a cloned child, with the other props of the trigger merged in.
 * The child wins a clash, as its `className` does. A handler on both runs the
 * handler of the child first, and its `preventDefault()` cancels the other.
 *
 * @internal
 */
function mergeTriggerProps(
	triggerProps: Record<string, unknown>,
	childProps: Record<string, unknown>,
): Record<string, unknown> {
	if (Object.keys(triggerProps).length === 0) return childProps

	const merged: Record<string, unknown> = { ...triggerProps, ...childProps }

	for (const [key, triggerValue] of Object.entries(triggerProps)) {
		const childValue = childProps[key]

		if (
			/^on[A-Z]/.test(key) &&
			typeof triggerValue === 'function' &&
			typeof childValue === 'function'
		) {
			merged[key] = composeEventHandlers(
				childValue as (event: SyntheticEvent) => void,
				triggerValue as (event: SyntheticEvent) => void,
			)
		}
	}

	return merged
}

/** Props for {@link TriggerElement}. @internal */
export type TriggerElementProps = {
	/**
	 * What the trigger shows. A single element child is cloned (see
	 * {@link triggerChild}). Anything else renders inside the own element of the
	 * trigger.
	 */
	children: ReactNode
	/** The own element of the trigger. A `button` gets `type="button"`. */
	as: 'button' | 'span'
	/**
	 * The anchor of the trigger. The own element always gets it. A cloned child
	 * gets it only when it is a host element with no `data-slot` of its own.
	 */
	slot: string
	/**
	 * The other props of the trigger. A cloned child merges its own props into
	 * them (see {@link mergeTriggerProps}).
	 */
	props: Record<string, unknown>
	/**
	 * Gives the props that the trigger owns from the props of the element: the
	 * merged props of a cloned child, or `props` on the own element. They replace
	 * the same keys. A handler that the trigger owns composes the handler of the
	 * element under its key itself.
	 */
	own: (props: Record<string, unknown>) => Record<string, unknown>
	/** The ref of the trigger. The `ref` of a cloned child joins it. */
	ref?: Ref<HTMLElement>
	/**
	 * The classes of the trigger. The `className` of a cloned child comes after
	 * them, so the child wins a clash.
	 */
	className?: string
}

/**
 * The element of a trigger. A single element child is cloned with the props of
 * the trigger, and anything else renders inside the own element of the
 * trigger. The two branches take the same props in the same order: the other
 * props of the trigger, then the props that the trigger owns, then the ref, the
 * slot, and the classes. Thus a trigger writes its rule once, in `own`.
 *
 * The trigger writes its `slot` on a cloned child only when the child is a
 * host element, such as a `<button>`, that has no `data-slot` of its own. A
 * component child, such as a `<Button>`, keeps the anchor that it writes for
 * itself. The key stays out of the props of a component child. An undefined
 * value also overrides an anchor that the component writes before its spread.
 *
 * @internal
 */
export function TriggerElement({
	children,
	as,
	slot,
	props,
	own,
	ref,
	className,
}: TriggerElementProps) {
	const child = triggerChild(children)

	// The ref of a cloned child (a React 19 ref as a prop) joins the ref of the
	// trigger, and both get the node.
	const setNode = useComposedRefs<HTMLElement>(child?.props.ref, ref)

	if (!child) {
		const Own = as as 'button'

		return (
			<Own
				data-slot={slot}
				{...props}
				{...own(props)}
				ref={setNode}
				{...(as === 'button' && { type: 'button' as const })}
				className={className}
			>
				{children}
			</Own>
		)
	}

	const childProps = mergeTriggerProps(props, child.props)

	// The clone renders the child's type through JSX, not through `cloneElement`.
	// The React Compiler rejects a ref passed to a function during render.
	const Child = child.type

	const mergedClassName = cn(className, child.props.className)

	return (
		<Child
			key={child.key}
			{...childProps}
			{...own(childProps)}
			ref={setNode}
			{...(typeof Child === 'string' && { 'data-slot': child.props['data-slot'] ?? slot })}
			{...(mergedClassName !== '' && { className: mergedClassName })}
		/>
	)
}

/**
 * Clones a single child, so that a click on it also runs `action` with the
 * click event. The `onClick` of the child runs first, and `action` runs also
 * when the child calls `preventDefault()`. `props` go on the clone after the merged `onClick`.
 *
 * A clear part, such as the clear of `FormFilters`, lends its action to the
 * child with this. The rest of the child stays as it is. A close part uses
 * {@link cloneCloseControl}.
 *
 * @internal
 */
export function cloneTriggerWithAction(
	child: ReactElement<{ onClick?: MouseEventHandler }>,
	action: MouseEventHandler,
	props?: Record<string, unknown>,
): ReactElement {
	return cloneElement(child, {
		onClick: composeEventHandlers(child.props.onClick, action, {
			checkForDefaultPrevented: false,
		}),
		...props,
	})
}

/**
 * Clones the single child of a close part, so that a click on it runs `close`,
 * as {@link cloneTriggerWithAction} does. A press on the child does not move
 * the focus. A focused field thus keeps its ring until the click closes the
 * surface, and the close then gives the focus back. The `onMouseDown` of the
 * child runs first.
 *
 * `PanelClose` and `PopoverClose` close with this, so each close control of
 * a Dialog, a Sheet, a Drawer, a CommandPalette, and a Popover keeps the focus
 * through its press. The backdrop of an overlay does the same.
 *
 * @internal
 */
export function cloneCloseControl(
	child: ReactElement<{ onClick?: MouseEventHandler; onMouseDown?: MouseEventHandler }>,
	close: MouseEventHandler,
): ReactElement {
	return cloneTriggerWithAction(child, close, {
		onMouseDown: composeEventHandlers(child.props.onMouseDown, keepFocusOnPress),
	})
}

/**
 * The open-state attributes of a disclosure trigger, for its own element or for
 * a cloned child. The trigger names the popup in `aria-haspopup` and its state
 * in `aria-expanded`. While the popup is open, the trigger names it in
 * `aria-controls` and stamps `data-open`. A disabled trigger stamps
 * `data-disabled`, and a trigger that stamps its own `data-disabled` keeps it.
 * The trigger owns these attributes, so they replace the same keys in `props`.
 *
 * @param props - The props of the trigger element: the merged props of a
 * cloned child, or the props of the own element of the trigger.
 * @internal
 */
export function triggerDisclosureProps(
	open: boolean,
	controls: string,
	haspopup: 'dialog' | 'menu' | undefined,
	props: { disabled?: unknown; 'data-disabled'?: unknown },
) {
	return {
		'aria-haspopup': haspopup,
		'aria-expanded': open,
		'aria-controls': open ? controls : undefined,
		'data-open': dataAttr(open),
		'data-disabled': dataAttr(props.disabled === true) ?? props['data-disabled'],
	}
}
