import { requireSession } from 'auth'
import { Flex } from 'ui/structure/flex'
import { EmptyCollection } from '@/components/empty-collection'
import { VinylHeader } from '@/components/vinyl-header'

/**
 * The page reads the session before it renders. The route blocks, so that a
 * guest goes to the sign-in and does not see the page first.
 */
export const instant = false

/** The collection of the signed-in user. A guest goes to `/login`. */
export default async function Page() {
	const { user } = await requireSession()

	return (
		<Flex direction="col" className="min-h-dvh">
			<VinylHeader user={user} />

			<main className="flex grow flex-col">
				<EmptyCollection />
			</main>
		</Flex>
	)
}
