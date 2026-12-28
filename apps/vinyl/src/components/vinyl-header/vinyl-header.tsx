import type { User } from 'auth'
import { Flex } from 'ui/structure/flex'
import { HeaderFinder } from '../record-finder'
import { HeaderEnd } from './header-end'
import { PageTrail } from './page-trail'

/** Props for {@link VinylHeader}. */
export type VinylHeaderProps = {
	/** The signed-in user, or none on a shared page that a visitor reads. */
	user?: User
}

/**
 * The bar at the top of the page: the trail, the scanner, the search, the
 * settings, and the menu of the user. Its height is fixed, because the bar of
 * the collection sticks under it (`CollectionBar`). Its buttons have the variant
 * and the gap of that bar, so the icons of the two line up.
 */
export function VinylHeader({ user }: VinylHeaderProps) {
	return (
		<Flex justify="between" align="center" gap="md" className="h-16 px-6">
			{/* `min-w-0` lets the trail give way, and `flex-1` gives it the room of its fit. */}
			<div className="min-w-0 flex-1">
				<PageTrail />
			</div>

			<Flex
				align="center"
				gap="lg"
				className="shrink-0 density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
			>
				<HeaderFinder />

				<HeaderEnd user={user} />
			</Flex>
		</Flex>
	)
}
