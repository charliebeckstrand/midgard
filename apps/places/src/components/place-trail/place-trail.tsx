'use client'

import { Fragment } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'

/** One step of a trail: what it says, and where it leads. */
export type PlaceTrailStep = {
	label: string
	/** The way to the step. Absent for a step that leads nowhere. */
	link?: {
		/** The address that `onPick` writes, for a new tab or a copied link. */
		href: string
		/** Moves the reader to the step in place, on a plain click. */
		onPick: () => void
	}
}

/** Props for {@link PlaceTrail}. */
export type PlaceTrailProps = {
	/** The trail, outermost first. The last step is where the reader is. */
	steps: readonly PlaceTrailStep[]
	/** The type scale the trail reads at, which is the caller's: a page title is not a panel's. */
	className?: string
}

/**
 * A breadcrumb trail that gives way from the left.
 *
 * It collapses rather than wraps. A trail is one line of orientation over a map
 * that owns the screen, and a wrapped one grows the header downward. It takes the
 * thing it describes to say where the reader is, and moves every control beside
 * it in the process. The fit is the one of a collapsing `Breadcrumb`: the steps
 * above the title give way whole, leftmost first, to one `…` mark, and the title
 * clips last.
 *
 * Give the trail a box that holds the row's full width (`flex-1`), because that
 * box is the room of the fit.
 */
export function PlaceTrail({ steps, className }: PlaceTrailProps) {
	return (
		<Breadcrumb collapse>
			<BreadcrumbList className={className}>
				{steps.map(({ label, link }, index) => (
					// By position, because two crumbs can share a label, such as New York
					// in New York. The trail grows and shrinks only at its tail.
					<Fragment key={index}>
						{index > 0 ? <BreadcrumbSeparator /> : null}

						<BreadcrumbItem>
							<BreadcrumbLink
								current={index === steps.length - 1}
								href={link?.href}
								// `font-semibold` beats the current crumb's `font-normal`, so the
								// trail reads as one title.
								className="font-semibold"
								onClick={link === undefined ? undefined : inPlaceClick(link.onPick)}
							>
								{label}
							</BreadcrumbLink>
						</BreadcrumbItem>
					</Fragment>
				))}
			</BreadcrumbList>
		</Breadcrumb>
	)
}
