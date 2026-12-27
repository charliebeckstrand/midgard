import type { User } from 'auth'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from 'ui/breadcrumb'
import { Link } from 'ui/link'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Flex } from 'ui/structure/flex'
import { HeaderFinder } from '../record-finder'
import { UserMenu } from '../user-menu'

/** Props for {@link VinylHeader}. */
export type VinylHeaderProps = {
	user: User
	/** The name of a page below the base page, such as that of a folder. The base page has none. */
	page?: string
}

/**
 * The bar at the top of the page: the trail, the scanner, the search, the
 * appearance settings, and the menu of the user. The trail is `Vinyl` on the
 * base page, and `Vinyl › Jazz` below it. A trail that does not fit gives way
 * from the left, so a long name shows as `… › Birthday presents`, as in the other apps.
 */
export function VinylHeader({ user, page }: VinylHeaderProps) {
	return (
		<Flex justify="between" align="center" gap="md" className="px-6 py-4">
			<h1 className="sr-only">{page ?? 'Vinyl'}</h1>

			{/* `min-w-0` lets the trail give way, and `flex-1` gives it the room of its fit. */}
			<div className="min-w-0 flex-1">
				<Breadcrumb collapse>
					<BreadcrumbList className="text-xl/8">
						{page === undefined ? (
							<BreadcrumbItem>
								<BreadcrumbLink current className="font-semibold">
									Vinyl
								</BreadcrumbLink>
							</BreadcrumbItem>
						) : (
							<>
								<BreadcrumbItem>
									<BreadcrumbLink href="/" render={<Link href="/" />} className="font-semibold">
										Vinyl
									</BreadcrumbLink>
								</BreadcrumbItem>

								<BreadcrumbSeparator />

								<BreadcrumbItem>
									<BreadcrumbLink current className="font-semibold">
										{page}
									</BreadcrumbLink>
								</BreadcrumbItem>
							</>
						)}
					</BreadcrumbList>
				</Breadcrumb>
			</div>

			<Flex align="center" gap="sm" className="shrink-0">
				<HeaderFinder />

				<AppearanceSettings />

				<UserMenu user={user} />
			</Flex>
		</Flex>
	)
}
