import { cloneElement, type ReactElement, type ReactNode } from 'react'
import type { FloatingPlacement } from '../../hooks/use-floating-panel'
import { hasContent } from '../../utilities/children'
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip'

type IconButtonTooltipProps = {
	/** The tooltip content. `true` shows `label`. Empty content gives no tooltip. */
	tooltip: ReactNode
	/** The accessible name of the button, which a tooltip of `true` shows. */
	label: string | undefined
	placement: FloatingPlacement | undefined
	/** The button. */
	children: ReactElement<{ 'aria-describedby'?: string }>
}

/**
 * Puts the tooltip of an icon-only button around it, or gives the button alone.
 * Shared by {@link IconButton} and {@link CopyButton}.
 *
 * A tooltip of `true` echoes the accessible name, so its description would say
 * the name a second time. The button then takes an explicit `aria-describedby`
 * of `undefined`, which wins over the description of the trigger. A description
 * from the caller stays.
 *
 * @internal
 */
export function IconButtonTooltip({ tooltip, label, placement, children }: IconButtonTooltipProps) {
	if (tooltip !== true && !hasContent(tooltip)) return children

	const echo = tooltip === true && !('aria-describedby' in children.props)

	return (
		<Tooltip placement={placement}>
			<TooltipTrigger>
				{echo ? cloneElement(children, { 'aria-describedby': undefined }) : children}
			</TooltipTrigger>
			<TooltipContent>{tooltip === true ? label : tooltip}</TooltipContent>
		</Tooltip>
	)
}
