import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Fragment } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuTrigger } from 'ui/menu'
import { Flex } from 'ui/structure/flex'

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

/** The menu of the last step: its title, the icon of the step, and its rows. */
export type TrailMenu = { title: string; icon: ReactNode; rows: ReactNode }

/** Props for {@link Trail}. */
export type TrailProps = {
	/** The steps, outermost first. The user is on the last one. */
	steps: readonly TrailStep[]
	/** The menu that a press on the last step opens, such as the other folders. */
	menu?: TrailMenu
	/** The type scale, because a page title is larger than the title of a drawer. */
	className: string
}

/**
 * The last step with a menu, as one button of its icon, its label, and a chevron.
 * The label gives way when the row runs out of room, and the other two stay.
 */
function MenuStep({ label, menu: { title, icon, rows } }: { label: string; menu: TrailMenu }) {
	return (
		<Menu placement="bottom-start">
			<MenuTrigger>
				{/* The children of a button are presentational, so the button carries the current mark. */}
				<button
					type="button"
					aria-current="page"
					className="group inline-flex min-w-0 max-w-full cursor-pointer rounded-sm text-start focus-visible:outline-2 focus-visible:outline-focus-600 focus-visible:outline-offset-2 focus-visible:focus-hue dark:focus-visible:outline-focus-500"
				>
					<Flex as="span" align="center" gap="sm" className="min-w-0">
						{icon}

						<Flex as="span" align="center" gap="xs" className="min-w-0">
							<BreadcrumbLink current className="font-semibold">
								{label}
							</BreadcrumbLink>

							<Icon
								icon={<ChevronDown />}
								className="text-zinc-500 group-hover:text-zinc-950 dark:text-zinc-400 dark:group-hover:text-white"
							/>
						</Flex>
					</Flex>
				</button>
			</MenuTrigger>

			<MenuContent title={title}>{rows}</MenuContent>
		</Menu>
	)
}

/**
 * A title that is also the way back. A trail that does not fit gives way from
 * the left, so a long name shows as `… › Godspeed You! Black Emperor`, as in the
 * other apps.
 */
export function Trail({ steps, menu, className }: TrailProps) {
	return (
		<Breadcrumb collapse>
			<BreadcrumbList className={className}>
				{steps.map(({ label, link }, index) => {
					const isLast = index === steps.length - 1

					return (
						// By position, because two steps can have one label, such as an album with the name of its artist.
						// The step with the menu stays one element when a step comes before it, so it keeps the focus.
						<Fragment key={menu && isLast ? 'menu' : index}>
							{index > 0 && <BreadcrumbSeparator />}

							<BreadcrumbItem>
								{menu && isLast ? (
									<MenuStep label={label} menu={menu} />
								) : (
									<BreadcrumbLink
										current={isLast}
										href={link?.href}
										onClick={link && inPlaceClick(link.onPick)}
										className="font-semibold"
									>
										{label}
									</BreadcrumbLink>
								)}
							</BreadcrumbItem>
						</Fragment>
					)
				})}
			</BreadcrumbList>
		</Breadcrumb>
	)
}
