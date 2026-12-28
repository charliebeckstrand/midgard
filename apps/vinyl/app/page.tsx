import { requireGateway, requireSession } from 'auth'
import { cookies } from 'next/headers'
import { Suspense } from 'react'
import { seed } from 'shared/queries'
import { StackedLayout } from 'ui/layouts'
import { Flex } from 'ui/structure/flex'
import { Collection } from '@/components/collection'
import { CollectionSettingsProvider } from '@/components/collection-settings'
import { FolderActionsProvider } from '@/components/folder-actions'
import { ImportProvider } from '@/components/import-dialog'
import { LoadingGrid } from '@/components/loading-grid'
import { RecordFinderProvider } from '@/components/record-finder'
import { VinylHeader } from '@/components/vinyl-header'
import { mimir } from '@/server/mimir'
import type { VinylFolder, VinylRecord } from '@/types'
import { SETTINGS_COOKIE } from '@/utilities/collection-settings'

/**
 * The page reads the session before it renders. The route blocks, so that a
 * guest goes to the sign-in and does not see the page first.
 */
export const instant = false

/** Props for {@link StoredCollection}: the read of each list. */
type StoredCollectionProps = {
	records: Promise<VinylRecord[] | undefined>
	folders: Promise<VinylFolder[] | undefined>
}

/** The records and the folders of the user, once their reads answer. */
async function StoredCollection({ records, folders }: StoredCollectionProps) {
	return <Collection records={seed((await records) ?? [])} folders={seed((await folders) ?? [])} />
}

/** The page while the records load. */
function LoadingCollection() {
	return (
		<Flex justify="center" align="center" aria-busy="true" className="grow pb-24">
			<LoadingGrid size="xl" label="Loading your records" />
		</Flex>
	)
}

/**
 * The collection of the signed-in user. A guest goes to `/login`.
 *
 * The reads of the records and of the folders start with the check of the session
 * and do not wait for it, because the gateway checks the session of each read
 * itself. The header does not wait for the records, which show a loading grid in their place.
 */
export default async function Page() {
	const records = requireGateway('/api/vinyl', () => mimir.GET('/api/vinyl'))

	const folders = requireGateway('/api/vinyl/folders', () => mimir.GET('/api/vinyl/folders'))

	// The redirect of an ended session leaves the reads with no reader, and Node
	// reports a refused promise that nothing reads.
	for (const read of [records, folders]) read.catch(() => {})

	const { user } = await requireSession()

	const settings = (await cookies()).get(SETTINGS_COOKIE)?.value

	return (
		<CollectionSettingsProvider cookie={settings}>
			<FolderActionsProvider>
				<RecordFinderProvider>
					<ImportProvider>
						<StackedLayout
							// The Grid scrolls its rows, so the page is as high as the screen and no higher.
							className="min-h-dvh has-data-[view=grid]:h-dvh"
							header={<VinylHeader user={user} />}
						>
							<Suspense fallback={<LoadingCollection />}>
								<StoredCollection records={records} folders={folders} />
							</Suspense>
						</StackedLayout>
					</ImportProvider>
				</RecordFinderProvider>
			</FolderActionsProvider>
		</CollectionSettingsProvider>
	)
}
