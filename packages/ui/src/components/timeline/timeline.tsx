'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useMemo } from 'react'
import { cn } from '../../core/cn'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { k } from '../../recipes/kata/timeline'
import type { TimelineOrientation, TimelineVariant } from './context'
import { TimelineContext } from './context'

/** Props for {@link Timeline}. */
export type TimelineProps = ComponentProps<'ol'> & {
	/**
	 * Layout axis. The list projects it onto its items with CSS, and gives it to the markers via context.
	 * @defaultValue 'vertical'
	 */
	orientation?: TimelineOrientation
	/**
	 * Marker/line treatment shared with the markers via context; `<TimelineItem>` can override per row.
	 * `plain` shows each icon with no disc. A dot stays `solid`.
	 * @defaultValue 'solid'
	 */
	variant?: TimelineVariant
}

/**
 * A sequence of events in order. It renders an `<ol>` of `<TimelineItem>` rows.
 * Lays out along `orientation`, vertical or horizontal. The list projects
 * the layout of its orientation onto its items with CSS, so the items and
 * their text parts render on the server. It gives `orientation` and `variant`
 * to the markers via context, so the markers and the connector lines stay
 * consistent across the run.
 *
 * The item spacing and the text take the step of the nearest density scope.
 * At `md` an item has `pb-8` below it, with a `text-lg` title.
 *
 * When one row has a `marker`, each dot of the list keeps the space of a disc.
 * Thus the titles start on one line.
 *
 * @remarks
 * A horizontal timeline scrolls its row inside the root. While the row
 * overflows, the edge with more items behind it fades (`omote.rail`). The
 * root is then also a tab stop
 * ({@link useScrollRegion}), so a keyboard user can scroll it. The root keeps
 * its `list` role and the name that you give it with `aria-label` or
 * `aria-labelledby`.
 */
export function Timeline({
	ref,
	orientation = 'vertical',
	variant = 'solid',
	className,
	children,
	...props
}: TimelineProps) {
	const value = useMemo(() => ({ orientation, variant }), [orientation, variant])

	const horizontal = orientation === 'horizontal'

	// No name goes to the hook. A `region` role replaces the `list` role of the
	// `<ol>`, and the cleanup of the hook removes the name it set, which can be
	// the name that the consumer gave.
	const scrollRegionRef = useScrollRegion()

	const setRoot = useComposedRefs<HTMLOListElement>(ref, horizontal ? scrollRegionRef : undefined)

	return (
		<TimelineContext value={value}>
			<ol
				{...props}
				ref={setRoot}
				data-slot="timeline"
				className={cn(k({ orientation }).base, className)}
			>
				{children}
			</ol>
		</TimelineContext>
	)
}
