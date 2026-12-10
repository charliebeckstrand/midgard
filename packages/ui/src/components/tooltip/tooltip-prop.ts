import type { ReactNode } from 'react'
import { isValidElement } from 'react'
import { hasContent } from '../../utilities/children'
import { isThenable } from '../../utilities/is-thenable'
import type { TooltipBaseProps } from './tooltip'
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
export type TooltipOptions = TooltipBaseProps &
	Pick<TooltipContentProps, 'size' | 'glass' | 'className' | 'surfaceClassName'> & {
		/** The content of the panel. `true` shows the accessible name of the trigger. */
		content: ReactNode
	}

/** The value of a `tooltip` prop: the content, or a {@link TooltipOptions}. */
export type TooltipValue = ReactNode | TooltipOptions

/**
 * The `tooltip` prop of a component that can be the trigger of a tooltip. A
 * component adds it to its props type, and renders
 * `<Tooltip content={tooltip}>` around the element that the tooltip describes.
 */
export type TooltipProp = {
	/**
	 * A tooltip on hover and on keyboard focus. Content shows in the panel and
	 * describes the trigger through `aria-describedby`, after the own
	 * description of the trigger. `true` shows the
	 * accessible name of the trigger, from its `aria-labelledby`, its
	 * `aria-label`, or its text, and follows a change of the name. It adds no
	 * description, so a screen reader does not read the name two times (WCAG
	 * 2.5.3). A trigger with no name shows no panel. The object form takes the
	 * content and the options of `<Tooltip>`, such as `placement`, `trigger`,
	 * and `delay`.
	 *
	 * @remarks A tap does not open a hover tooltip, so a touch screen shows no
	 * tooltip. A trigger that matches `:disabled` shows no tooltip. An element
	 * that takes no focus, such as a Badge with no `href`, opens its tooltip on a
	 * pointer hover only. Its content must add to the page and not be the only
	 * copy of a fact. A form control takes no `tooltip` prop, because the
	 * description of its field is its help text.
	 * @defaultValue no tooltip
	 */
	tooltip?: TooltipValue
}

/** A tooltip that {@link resolveTooltip} reads from a `tooltip` prop. @internal */
export type ResolvedTooltip = Omit<TooltipOptions, 'content'> & {
	content: ReactNode
	/**
	 * Whether the content is the accessible name of the trigger (`true`). The
	 * trigger then takes no description from the tooltip.
	 */
	echo: boolean
}

/**
 * Whether a value is the object form of a `tooltip` prop. A React element, an
 * array, and a promise are content, because React renders each of them.
 */
function isTooltipOptions(value: TooltipValue): value is TooltipOptions {
	return (
		typeof value === 'object' &&
		value !== null &&
		!isValidElement(value) &&
		!Array.isArray(value) &&
		!isThenable(value) &&
		'content' in value
	)
}

/**
 * Reads a `tooltip` prop. A content of `true` stays `true`, and the panel shows
 * the accessible name of the trigger in its place.
 *
 * @param value - The value of the `tooltip` prop.
 * @returns The tooltip, or `null` for a value with no content.
 * @internal
 */
export function resolveTooltip(value: TooltipValue | undefined): ResolvedTooltip | null {
	const { content, ...options } = isTooltipOptions(value) ? value : { content: value }

	if (content === true) return { ...options, content, echo: true }

	return isThenable(content) || hasContent(content) ? { ...options, content, echo: false } : null
}

/**
 * The text of a `tooltip` prop as the name of a trigger that has no name. The
 * text becomes the `aria-label` of the trigger, and the tooltip becomes `true`,
 * so it shows that name and adds no description (WCAG 2.5.3).
 *
 * @param value - The value of the `tooltip` prop.
 * @returns The name and the tooltip, or `undefined` for content that is not text.
 * @internal
 */
export function nameFromTooltip(
	value: TooltipValue | undefined,
): { label: string; tooltip: TooltipValue } | undefined {
	const options = isTooltipOptions(value) ? value : undefined

	const content = options ? options.content : value

	if (typeof content !== 'string' || content.trim() === '') return undefined

	return { label: content, tooltip: options ? { ...options, content: true } : true }
}
