import { isValidElement, type ReactNode } from 'react'
import { hasContent } from '../../utilities/children'
import type { TooltipOptions } from './tooltip'
import type { TooltipContentProps } from './tooltip-content'

/**
 * The object form of a `tooltip` prop: the content, and the options of
 * `<Tooltip>` and `<TooltipContent>`.
 *
 * @remarks A `trigger` of `'click'` shows the tooltip on a touch screen. Use it
 * only on a trigger that has no action of its own, such as an info button. A
 * click on a button with an action runs the action and also toggles the
 * tooltip.
 */
export type TooltipConfig = TooltipOptions &
	Pick<TooltipContentProps, 'size' | 'glass' | 'className' | 'surfaceClassName'> & {
		/** The content of the panel. `true` shows the accessible name of the trigger. */
		content: ReactNode
	}

/** The value of a `tooltip` prop: the content, or a {@link TooltipConfig}. */
export type TooltipValue = ReactNode | TooltipConfig

/**
 * The `tooltip` prop of a component that can be the trigger of a tooltip. A
 * component adds it to its props type, and renders
 * `<Tooltip content={tooltip} name={label}>` around the element that the
 * tooltip describes.
 */
export type TooltipProp = {
	/**
	 * A tooltip on hover and on keyboard focus. Content shows in the panel and
	 * describes the trigger through `aria-describedby`. `true` shows the
	 * `aria-label` of the trigger and adds no description, so a screen reader
	 * does not read the name two times (WCAG 2.5.3). The object form takes the
	 * content and the options of `<Tooltip>`, such as `placement`, `trigger`,
	 * and `delay`.
	 *
	 * @remarks A tap does not open a hover tooltip, so a touch screen shows no
	 * tooltip. A trigger that matches `:disabled` shows no tooltip. An element
	 * that takes no focus, such as a Badge with no `href`, opens its tooltip on a
	 * pointer hover only. Its content must add to the page and not be the only
	 * copy of a fact.
	 * @defaultValue no tooltip
	 */
	tooltip?: TooltipValue
}

/** Content that is not `true`, for a trigger with no name to show. */
type UnnamedContent = Exclude<ReactNode, boolean>

/**
 * The `tooltip` prop of a trigger whose accessible name has no text to show,
 * such as a name from `aria-labelledby`. `true` shows the name, so this type
 * leaves it out. A component intersects it with {@link TooltipProp}.
 * @internal
 */
export type UnnamedTooltipProp = {
	/** Tooltip content. The name has no text to show, so `true` is not available. */
	tooltip?: UnnamedContent | (Omit<TooltipConfig, 'content'> & { content: UnnamedContent })
}

/** A tooltip that {@link resolveTooltip} reads from a `tooltip` prop. @internal */
export type ResolvedTooltip = Omit<TooltipConfig, 'content'> & {
	content: ReactNode
	/**
	 * Whether the content is the accessible name of the trigger. The trigger
	 * then takes no description from the tooltip.
	 */
	echo: boolean
}

/**
 * Whether a value is the object form of a `tooltip` prop. A React element, an
 * array, and a promise are content, because React renders each of them.
 */
function isTooltipConfig(value: TooltipValue): value is TooltipConfig {
	return (
		typeof value === 'object' &&
		value !== null &&
		!isValidElement(value) &&
		!Array.isArray(value) &&
		!isThenable(value) &&
		'content' in value
	)
}

/** Whether a value is a promise. `hasContent` cannot walk a promise, so it is content. */
function isThenable(value: unknown): value is PromiseLike<unknown> {
	return typeof value === 'object' && value !== null && 'then' in value
}

/**
 * Reads a `tooltip` prop. `true` gives the accessible name as the content, and
 * a name of `undefined` then gives no tooltip.
 *
 * @param value - The value of the `tooltip` prop.
 * @param name - The accessible name of the trigger.
 * @returns The tooltip, or `null` for a value with no content.
 * @internal
 */
export function resolveTooltip(
	value: TooltipValue | undefined,
	name: string | undefined,
): ResolvedTooltip | null {
	const { content, ...options } = isTooltipConfig(value) ? value : { content: value }

	if (content === true) return name ? { ...options, content: name, echo: true } : null

	return isThenable(content) || hasContent(content) ? { ...options, content, echo: false } : null
}
