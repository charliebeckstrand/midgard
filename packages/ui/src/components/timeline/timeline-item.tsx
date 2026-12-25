import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/timeline'
import type { TimelineVariant } from './context'
import type { TimelineMarkerConfig } from './timeline-marker'
import { TimelineMarker } from './timeline-marker'

/**
 * Props for {@link TimelineItem}. The marker keys ({@link TimelineMarkerConfig})
 * set the marker and the connector lines of the row. The `<li>` takes the rest. The
 * row gives `color` to its marker.
 */
export type TimelineItemProps = Omit<ComponentProps<'li'>, 'color'> & {
	/**
	 * Marks this row as the active step; sets `aria-current` and a `data-current` styling hook.
	 * @defaultValue false
	 */
	current?: boolean
	/**
	 * Overrides the marker treatment inherited from `<Timeline>` for this row only.
	 * It sets the fill of the dot, or of the disc behind an icon. `plain` shows
	 * the icon with no disc.
	 *
	 * @defaultValue `'solid'`, or the `variant` of the enclosing `<Timeline>`.
	 */
	variant?: TimelineVariant
} & TimelineMarkerConfig

/**
 * A single `<li>` row within a `<Timeline>`. Renders its marker from
 * the marker keys and its `variant`. It carries `aria-current` when `current`.
 *
 * @remarks Static leaf: renders in React Server Components. The list projects
 * the layout of its orientation onto the item. The marker is the client part
 * of the row.
 */
export function TimelineItem(props: TimelineItemProps) {
	const {
		current,
		variant,
		pulse,
		lineBefore,
		lineAfter,
		status,
		color,
		marker,
		className,
		children,
		...rest
	} = props

	return (
		<li
			data-slot="timeline-item"
			{...rest}
			data-current={dataAttr(current)}
			aria-current={current ? 'step' : undefined}
			className={cn(k().item, className)}
		>
			<TimelineMarker
				pulse={pulse}
				lineBefore={lineBefore}
				lineAfter={lineAfter}
				status={status}
				color={color}
				marker={marker}
				variant={variant}
			/>
			{children}
		</li>
	)
}
