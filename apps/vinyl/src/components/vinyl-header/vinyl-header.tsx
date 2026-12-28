import type { User } from 'auth'
import { Button } from 'ui/button'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Flex } from 'ui/structure/flex'
import { CoverSizeField } from '../collection-settings'
import { HeaderFinder } from '../record-finder'
import { SharingField } from '../sharing-field'
import { UserMenu } from '../user-menu'
import { PageTrail } from './page-trail'

/** The tab of the settings of the app, after the "UI" tab of the appearance pickers. */
const TABS = [
	{
		label: 'Collection',
		children: (
			<>
				<SharingField />
				<CoverSizeField />
			</>
		),
	},
]

/** Props for {@link VinylHeader}. */
export type VinylHeaderProps = {
	/** The signed-in user, or none on a shared page that a visitor reads. */
	user?: User
}

/**
 * The bar at the top of the page: the trail, the scanner, the search, the
 * settings, and the menu of the user. A visitor has a link to the
 * sign-in in the place of the menu.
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

				<AppearanceSettings tabs={TABS} />

				{user ? (
					<UserMenu user={user} />
				) : (
					<Button variant="soft" size="sm" href="/login">
						Sign in
					</Button>
				)}
			</Flex>
		</Flex>
	)
}
