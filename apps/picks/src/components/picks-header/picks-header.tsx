import type { User } from 'auth'
import type { ReactNode } from 'react'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { Link } from 'ui/link'
import { Placeholder } from 'ui/placeholder'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Flex } from 'ui/structure/flex'
import { UserMenu } from '../user-menu'

/**
 * The bar of a header: the trail on the left and the menu on the right. The
 * trail is `Schedule` alone with no `week`, and `Schedule › Week N` with one,
 * where `Schedule` goes back. The menu has the least height of a button, because
 * its `flush` buttons give the bar none.
 */
function HeaderBar({ week, menu }: { week?: ReactNode; menu: ReactNode }) {
	return (
		<div className="border-b border-zinc-950/10 px-6 py-4 dark:border-white/10">
			<Flex justify="between" align="center" gap="md">
				<Breadcrumb className="min-w-0">
					<BreadcrumbList className="text-xl/8">
						{week === undefined ? (
							<BreadcrumbItem>
								<BreadcrumbLink current className="font-semibold">
									Schedule
								</BreadcrumbLink>
							</BreadcrumbItem>
						) : (
							<>
								<BreadcrumbItem>
									<BreadcrumbLink href="/" render={<Link href="" />} className="font-semibold">
										Schedule
									</BreadcrumbLink>
								</BreadcrumbItem>

								<BreadcrumbSeparator />

								<BreadcrumbItem>{week}</BreadcrumbItem>
							</>
						)}
					</BreadcrumbList>
				</Breadcrumb>

				<Flex
					align="center"
					gap="lg"
					className="density-min-h-[6.5,8,9.5,11,12.5] density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
				>
					{menu}
				</Flex>
			</Flex>
		</div>
	)
}

type PicksHeaderProps = {
	user: User
	/** The label of the open week, or `undefined` on the schedule. */
	week?: string
}

/** The bar at the top of each page. The title is the trail. */
export function PicksHeader({ user, week }: PicksHeaderProps) {
	return (
		<HeaderBar
			week={
				week === undefined ? undefined : (
					<BreadcrumbLink current className="font-semibold">
						{week}
					</BreadcrumbLink>
				)
			}
			menu={
				<>
					<AppearanceSettings variant="flush" />
					<UserMenu user={user} />
				</>
			}
		/>
	)
}

/**
 * The header of a week while the week loads: `Schedule`, which goes back at
 * once, and placeholders for the week, the settings, and the menu of the user.
 * The settings have a placeholder and not their button, because a dialog that
 * opens here closes when the page comes in.
 */
export function WeekHeaderSkeleton() {
	return (
		<HeaderBar
			week={<Placeholder className="h-5 w-20" />}
			menu={
				// The icons of the two buttons at the default density, so the bar and the marks keep their place.
				<>
					<Placeholder className="size-5 shrink-0 rounded-full" />

					<Placeholder className="size-5 shrink-0 rounded-full" />
				</>
			}
		/>
	)
}
