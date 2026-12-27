import { requireGateway, requireSession } from 'auth'
import { cookies } from 'next/headers'
import { Suspense } from 'react'
import { seed } from 'shared/queries'
import { StackedLayout } from 'ui/layouts'
import { Loading } from 'ui/loading'
import { Flex } from 'ui/structure/flex'
import { Collection } from '@/components/collection'
import { CollectionSettingsProvider } from '@/components/collection-settings'
import { RecordFinderProvider } from '@/components/record-finder'
import { VinylHeader } from '@/components/vinyl-header'
import { mimir } from '@/server/mimir'
import type { VinylRecord } from '@/types'
import { SETTINGS_COOKIE } from '@/utilities/collection-settings'

/**
 * The page reads the session before it renders. The route blocks, so that a
 * guest goes to the sign-in and does not see the page first.
 */
export const instant = false

/** The records of the user, once their read answers. */
async function StoredCollection({ read }: { read: Promise<VinylRecord[] | undefined> }) {
	return <Collection initial={seed((await read) ?? [])} />
}

/** The page while the records load. */
function LoadingCollection() {
	return (
		<Flex justify="center" align="center" aria-busy="true" className="grow pb-24">
			<Loading variant="grid" label="Loading your records" />
		</Flex>
	)
}

/**
 * The collection of the signed-in user. A guest goes to `/login`.
 *
 * The read of the records starts with the check of the session and does not wait
 * for it, because the gateway checks the session of each read itself. The header
 * does not wait for the records, which show a loading grid in their place.
 */
export default async function Page() {
	const read = requireGateway('/api/vinyl', () => mimir.GET('/api/vinyl'))

	// The redirect of an ended session leaves the read with no reader, and Node
	// reports a refused promise that nothing reads.
	read.catch(() => {})

	const { user } = await requireSession()

	const settings = (await cookies()).get(SETTINGS_COOKIE)?.value

	return (
		<CollectionSettingsProvider cookie={settings}>
			<RecordFinderProvider>
				<StackedLayout
					// The Grid scrolls its rows, so the page is as high as the screen and no higher.
					className="min-h-dvh has-data-[view=grid]:h-dvh"
					header={<VinylHeader user={user} />}
				>
					<Suspense fallback={<LoadingCollection />}>
						<StoredCollection read={read} />
					</Suspense>
				</StackedLayout>
			</RecordFinderProvider>
		</CollectionSettingsProvider>
	)
}
