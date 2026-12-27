import { requireSession } from 'auth'
import { StackedLayout } from 'ui/layouts'
import { EmptyCollection } from '@/components/empty-collection'
import { RecordFinderProvider } from '@/components/record-finder'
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
		<RecordFinderProvider>
			<StackedLayout className="min-h-dvh" header={<VinylHeader user={user} />}>
				<EmptyCollection />
			</StackedLayout>
		</RecordFinderProvider>
	)
}
