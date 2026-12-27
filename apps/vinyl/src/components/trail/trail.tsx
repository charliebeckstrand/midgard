import { Fragment } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'

/** One step of a {@link Trail}: its label, and the way back to it. */
export type TrailStep = {
	label: string
	/** The way to the step. The last step has none, because the user is there. */
	link?: {
		/** The address of the step, for a new tab or a copied link. */
		href: string
		/** Goes to the step in place, on a plain click. */
		onPick: () => void
	}
}

/** Props for {@link Trail}. */
export type TrailProps = {
	/** The steps, outermost first. The user is on the last one. */
	steps: readonly TrailStep[]
	/** The type scale, because a page title is larger than the title of a drawer. */
	className: string
}

/**
 * A title that is also the way back. A trail that does not fit gives way from
 * the left, so a long name shows as `… › Godspeed You! Black Emperor`, as in the
 * other apps.
 */
export function Trail({ steps, className }: TrailProps) {
	return (
		<Breadcrumb collapse>
			<BreadcrumbList className={className}>
				{steps.map(({ label, link }, index) => (
					// By position, because two steps can have one label, such as an album with the name of its artist.
					<Fragment key={index}>
						{index > 0 && <BreadcrumbSeparator />}

						<BreadcrumbItem>
							<BreadcrumbLink
								current={index === steps.length - 1}
								href={link?.href}
								onClick={link && inPlaceClick(link.onPick)}
								className="font-semibold"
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
