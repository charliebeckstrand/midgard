'use client'

import type { ReactNode } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useIntl } from '../../primitives/intl/context'
import type { Color } from '../../recipes'
import { k as statusKata } from '../../recipes/kata/status'
import { k } from '../../recipes/kata/timeline'
import { hasContent } from '../../utilities/children'
import type { StatusDotProps } from '../status'
import { StatusDot } from '../status'
import { statusMessages } from '../status/status-messages'
import { Swatch } from '../swatch'
import type { TimelineVariant } from './context'
import { useTimeline } from './context'

/**
 * The marker keys of {@link TimelineItem}. `status` and `color` are mutually exclusive:
 * `status` gives the marker the color and the name of a status, and `color` is
 * decorative. `marker` takes the place of the dot, in that color.
 */
export type TimelineMarkerConfig = {
	/**
	 * Animates the marker.
	 * @defaultValue false
	 */
	pulse?: StatusDotProps['pulse']
	/** Connector-line color leading into the marker. @defaultValue 'zinc' */
	lineBefore?: Color
	/** Connector-line color leading out of the marker. @defaultValue 'zinc' */
	lineAfter?: Color
	/**
	 * An `<Icon>` or an `<Avatar>` in place of the dot. The icon sits in a disc in
	 * the color of the `status` or of the `color`, and the avatar covers the disc.
	 * Give them no `size`. When the marker tells something that the text does not,
	 * give the icon a `label`, or the avatar an `alt`.
	 *
	 * @defaultValue No marker: the row shows a dot.
	 */
	marker?: ReactNode
} & (
	| {
			/**
			 * The status of the row. The marker takes the color of the status, and the
			 * name of the status for a screen reader.
			 *
			 * @defaultValue No status: the marker has no name and takes the color of `'inactive'`.
			 */
			status?: StatusDotProps['status']
			color?: never
	  }
	| {
			/**
			 * The color of a decorative marker with no name. Set it in place of `status`.
			 *
			 * @defaultValue No color: the marker takes the color of the `status`.
			 */
			color?: Color
			status?: never
	  }
)

/** Props for {@link TimelineMarker}: each marker key, and the `variant` of the row. @internal */
type TimelineMarkerProps = Pick<TimelineMarkerConfig, keyof TimelineMarkerConfig> & {
	variant?: TimelineVariant | undefined
}

/**
 * Marker and connector lines for a timeline row. A `marker` with content
 * renders in a disc, in the color of the `status` or of the `color`. A `color` renders a decorative `<Swatch>` dot in that hue.
 * Without them, the row renders a `<StatusDot>`, with a name when `status` is
 * set. Each one is styled to the orientation from context, and to the
 * `variant` of the row or else of the context. ARIA stays on the parent `<li>`.
 *
 * @internal
 */
export function TimelineMarker({
	status,
	color,
	pulse,
	marker,
	lineBefore,
	lineAfter,
	variant: variantProp,
}: TimelineMarkerProps) {
	const { orientation, variant: contextVariant } = useTimeline()

	const variant = variantProp ?? contextVariant

	// A dot with no fill does not show, so `plain` changes only a disc.
	const fill = variant === 'plain' ? 'solid' : variant

	const intl = useIntl()

	// Names a marker that carries a semantic status. A marker with a `color` stays decorative.
	const statusName = status ? intl.formatMessage(statusMessages[status]) : undefined

	const disc = hasContent(marker)

	return (
		<span
			data-slot="timeline-marker"
			// The list reads the mark to give each dot the space of a disc.
			data-disc={dataAttr(disc)}
			// ARIA stays on the TimelineItem <li>, which announces aria-current; the
			// marker carries none.
			className={k({ orientation, lineBefore, lineAfter, disc }).marker.base}
		>
			{disc && (
				// The step of an avatar with the size of the disc.
				<span
					data-density="sm"
					className={cn(
						k({ variant, pulse }).marker.disc,
						k.tint[variant][color ?? statusKata.hue[status ?? 'inactive']],
					)}
				>
					{marker}
					{statusName && <span className="sr-only">{statusName}</span>}
				</span>
			)}
			{!disc && color != null && (
				// A color-only marker is decorative: paint the dot straight from the
				// marker hue via <Swatch>. <StatusDot> forces its own status color and
				// omits `color`, so the requested hue can reach the dot only this way.
				<Swatch
					shape="circle"
					variant={fill}
					className={cn(k.color[color], k({ pulse }).marker.dot)}
				/>
			)}
			{!disc && color == null && (
				<StatusDot
					variant={fill}
					status={status}
					pulse={pulse}
					label={statusName}
					className={k().marker.dot}
				/>
			)}
		</span>
	)
}
