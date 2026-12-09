'use client'

import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import type { Color } from '../../recipes'
import { k } from '../../recipes/kata/timeline'
import type { StatusDotProps } from '../status'
import { StatusDot } from '../status'
import { statusMessages } from '../status/status-messages'
import { Swatch } from '../swatch'
import type { TimelineVariant } from './context'
import { useTimeline } from './context'

/**
 * The marker keys of {@link TimelineItem}. `status` and `color` are mutually exclusive:
 * `status` drives a semantic `<StatusDot>` (and names it), `color` paints a
 * decorative dot.
 */
export type TimelineMarkerConfig = {
	/**
	 * Animates the status dot.
	 * @defaultValue false
	 */
	pulse?: StatusDotProps['pulse']
	/** Connector-line color leading into the marker. @defaultValue 'zinc' */
	lineBefore?: Color
	/** Connector-line color leading out of the marker. @defaultValue 'zinc' */
	lineAfter?: Color
} & (
	| {
			/**
			 * The status of the dot. The dot is a named StatusDot in the color of the status.
			 *
			 * @defaultValue No status: the dot has no name and takes the color of `'inactive'`.
			 */
			status?: StatusDotProps['status']
			color?: never
	  }
	| {
			/**
			 * The color of a decorative dot with no name. Set it in place of `status`.
			 *
			 * @defaultValue No color: the dot is a StatusDot in the color of the `status`.
			 */
			color?: Color
			status?: never
	  }
)

/**
 * Dot and connector lines for a timeline row. It renders a semantic, labeled
 * `<StatusDot>` when `status` is set, and a decorative `<Swatch>` dot in the
 * requested hue when `color` is set. Both are styled to the orientation from
 * context, and to the `variant` of the row or else of the context. ARIA stays
 * on the parent `<li>`; the marker itself is decorative.
 *
 * @internal
 */
export function TimelineMarker({
	status,
	color,
	pulse,
	lineBefore,
	lineAfter,
	variant: variantProp,
}: TimelineMarkerConfig & { variant?: TimelineVariant | undefined }) {
	const { orientation, variant: contextVariant } = useTimeline()

	const variant = variantProp ?? contextVariant

	const intl = useIntl()

	return (
		<span
			data-slot="timeline-marker"
			// ARIA stays on the TimelineItem <li>, which announces aria-current; the
			// decorative marker carries none.
			className={k({ orientation, lineBefore, lineAfter }).marker.base}
		>
			{color != null ? (
				// A color-only marker is decorative: paint the dot straight from the
				// marker hue via <Swatch>. <StatusDot> forces its own status color and
				// omits `color`, so the requested hue can reach the dot only this way.
				<Swatch
					shape="circle"
					variant={variant}
					color={cn(k.color[color])}
					className={k({ pulse }).marker.dot}
				/>
			) : (
				<StatusDot
					variant={variant}
					status={status}
					pulse={pulse}
					// Names the dot when it carries a semantic status; a color-only marker stays decorative.
					label={status ? intl.formatMessage(statusMessages[status]) : undefined}
					className={k().marker.dot}
				/>
			)}
		</span>
	)
}
