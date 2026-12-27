import type { User } from 'auth'
import { Heading } from 'ui/heading'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Flex } from 'ui/structure/flex'
import { UserMenu } from '../user-menu'

/** The bar at the top of the page: the title, the appearance settings, and the menu of the user. */
export function VinylHeader({ user }: { user: User }) {
	return (
		<Flex justify="between" align="center" gap="md" className="px-6 py-4">
			<Heading className="min-w-0 truncate text-xl/8 font-semibold">All records</Heading>

			<Flex align="center" gap="sm" className="shrink-0">
				<AppearanceSettings />

				<UserMenu user={user} />
			</Flex>
		</Flex>
	)
}
