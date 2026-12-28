'use client'

import { Fragment } from 'react'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { inPlaceClick } from '../in-place-click'
import { StepCount } from './step-count'
import type { TrailMenuProps } from './trail-menu'
import { TrailMenu } from './trail-menu'

/** One step of a {@link Trail}: its label, its count, and the way back to it. */
export type TrailStep = {
	label: string
	/** How many items the step has, in parentheses after its label. It stays whole when the label clips. */
	count?: number
	/** The way to the step. A step that leads nowhere has none, such as the last step. */
	link?: {
		/** The address of the step, for a new tab or a copied link. */
		href: string
		/** Goes to the step in place, on a plain click. */
		onPick: () => void
	}
}

/** Props for {@link Trail}. */
export type TrailProps = {
	/** The steps, outermost first. The reader is on the last one. */
	steps: readonly TrailStep[]
	/** The menu that a press on the last step opens, such as the other folders. */
	menu?: Pick<TrailMenuProps, 'icon' | 'title' | 'rows'>
	/** The type scale, because a page title is larger than the title of a drawer. */
	className: string
}

/**
 * A title that is also the way back. A trail that does not fit stays on one line
 * and gives way from the left: the first steps become one `…` mark, and the last
 * step clips last.
 *
 * Give the trail a box that holds the full width of the row (`flex-1`), because
 * that box is the room of the fit.
 */
export function Trail({ steps, menu, className }: TrailProps) {
	return (
		<Breadcrumb collapse>
			<BreadcrumbList className={className}>
				{steps.map(({ label, count, link }, index) => {
					const isLast = index === steps.length - 1

					return (
						// By position, because two steps can have one label, such as New York in New York.
						// The step with the menu stays one element when a step comes before it, so it keeps the focus.
						<Fragment key={menu && isLast ? 'menu' : index}>
							{index > 0 && <BreadcrumbSeparator />}

							<BreadcrumbItem>
								{menu && isLast ? (
									<TrailMenu label={label} count={count} current {...menu} />
								) : (
									<StepCount count={count}>
										<BreadcrumbLink
											current={isLast}
											href={link?.href}
											onClick={link && inPlaceClick(link.onPick)}
											// The weight replaces that of the current step, so the trail reads as one title.
											className="font-semibold"
										>
											{label}
										</BreadcrumbLink>
									</StepCount>
								)}
							</BreadcrumbItem>
						</Fragment>
					)
				})}
			</BreadcrumbList>
		</Breadcrumb>
	)
}
