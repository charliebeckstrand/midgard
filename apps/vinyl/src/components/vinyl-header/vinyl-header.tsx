import { Flex } from 'ui/structure/flex'
import { HeaderFinder } from '../record-finder'
import { HeaderEnd } from './header-end'
import { PageTrail } from './page-trail'

/** Props for {@link VinylHeader}. */
export type VinylHeaderProps = {
	/** The name of the signed-in user on Discogs, or none on a shared page that a visitor reads. */
	username?: string
}

/**
 * The one bar at the top of the page: the trail, the search, and the menu of the user. The
 * records scroll under it, so their `scroll-mt` keeps them clear of it. The space
 * that it gives up at its bottom is at the top of the page, for the focus ring of the
 * records (`Collection`).
 */
export function VinylHeader({ username }: VinylHeaderProps) {
	return (
		<Flex justify="between" align="center" gap="md" data-view="bar" className="h-15 px-6 pt-1">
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

				<HeaderEnd username={username} />
			</Flex>
		</Flex>
	)
}
