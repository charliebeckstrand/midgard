import { cloneElement, type ReactElement } from 'react'
import { Tooltip } from './tooltip'
import { TooltipContent } from './tooltip-content'
import { resolveTooltip, type TooltipValue } from './tooltip-prop'
import { TooltipTrigger } from './tooltip-trigger'

/** Props for {@link TooltipWrap}. */
export type TooltipWrapProps = {
	/** The value of the `tooltip` prop of the component. */
	tooltip: TooltipValue | undefined
	/** The accessible name of the trigger, which a tooltip of `true` shows. */
	name?: string
	/**
	 * The element that the tooltip describes. It must put its props and its
	 * `ref` on the focusable node, as `<TooltipTrigger>` requires.
	 */
	children: ReactElement<{ 'aria-describedby'?: string }>
}

/**
 * Puts the tooltip of a `tooltip` prop around an element, or gives the element
 * alone. A component that takes the `TooltipProp` type renders it around the node
 * that the tooltip describes.
 *
 * @remarks It has no directive and calls no hook. A static component that
 * renders it stays static, and only a component with a tooltip renders the
 * client `<Tooltip>`.
 *
 * A tooltip of `true` shows `name`. The trigger then takes an explicit
 * `aria-describedby` of `undefined`, which wins over the description of the
 * tooltip, so a screen reader does not read the name two times. An
 * `aria-describedby` of the caller stays.
 *
 * @example
 * ```tsx
 * export type ChipProps = TooltipProp & ComponentProps<'button'>
 *
 * export function Chip({ tooltip, ...props }: ChipProps) {
 * 	return (
 * 		<TooltipWrap tooltip={tooltip} name={props['aria-label']}>
 * 			<button type="button" {...props} />
 * 		</TooltipWrap>
 * 	)
 * }
 * ```
 */
export function TooltipWrap({ tooltip, name, children }: TooltipWrapProps) {
	const resolved = resolveTooltip(tooltip, name)

	if (!resolved) return children

	const { content, echo, size, glass, className, surfaceClassName, ...options } = resolved

	const describes = !echo || 'aria-describedby' in children.props

	return (
		<Tooltip {...options}>
			<TooltipTrigger>
				{describes ? children : cloneElement(children, { 'aria-describedby': undefined })}
			</TooltipTrigger>
			<TooltipContent
				size={size}
				glass={glass}
				className={className}
				surfaceClassName={surfaceClassName}
			>
				{content}
			</TooltipContent>
		</Tooltip>
	)
}
