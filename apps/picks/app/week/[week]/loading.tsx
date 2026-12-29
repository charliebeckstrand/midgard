import { Container } from 'ui/structure/container'
import { GameCardSkeleton, GameGrid } from '@/components/game-card'
import { PageFrame } from '@/components/page-frame'
import { WeekHeaderSkeleton } from '@/components/picks-header'

/** The number of game cards that the skeleton shows: a full row at each width. */
const CARDS = 6

/**
 * A week while it loads. The page reads the session, the games, and the picks
 * before it renders, so a navigation shows this shape at once in its place.
 */
export default function Loading() {
	return (
		<PageFrame header={<WeekHeaderSkeleton />}>
			{/* The region is busy while the week loads. The skeletons are hidden from a screen reader. */}
			<Container width="full" padding="lg" className="py-6" aria-busy="true">
				<GameGrid>
					{Array.from({ length: CARDS }, (_, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: the skeletons are the same, and never move
						<GameCardSkeleton key={index} />
					))}
				</GameGrid>
			</Container>
		</PageFrame>
	)
}
