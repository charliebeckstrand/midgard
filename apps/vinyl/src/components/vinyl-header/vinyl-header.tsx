import type { User } from 'auth'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Flex } from 'ui/structure/flex'
import { CoverSizeField } from '../collection-settings'
import { HeaderFinder } from '../record-finder'
import { UserMenu } from '../user-menu'
import { PageTrail } from './page-trail'

/** Props for {@link VinylHeader}. */
export type VinylHeaderProps = {
	user: User
}

/**
 * The bar at the top of the page: the trail, the scanner, the search, the
 * appearance settings, and the menu of the user.
 */
export function VinylHeader({ user }: VinylHeaderProps) {
	return (
		<Flex justify="between" align="center" gap="md" className="px-6 py-4">
			{/* `min-w-0` lets the trail give way, and `flex-1` gives it the room of its fit. */}
			<div className="min-w-0 flex-1">
				<PageTrail />
			</div>

			<Flex align="center" gap="sm" className="shrink-0">
				<HeaderFinder />

				<AppearanceSettings>
					<CoverSizeField />
				</AppearanceSettings>

				<UserMenu user={user} />
			</Flex>
		</Flex>
	)
}
