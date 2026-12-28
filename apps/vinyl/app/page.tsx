import { requireGateway, requireSession } from 'auth'
import { cookies } from 'next/headers'
import { Suspense } from 'react'
import { seed } from 'shared/queries'
import { Flex } from 'ui/structure/flex'
import { Collection } from '@/components/collection'
import { CollectionSettingsProvider } from '@/components/collection-settings'
import { FolderActionsProvider } from '@/components/folder-actions'
import { ImportProvider } from '@/components/import-dialog'
import { LoadingGrid } from '@/components/loading-grid'
import { RecordFinderProvider } from '@/components/record-finder'
import { RecordsLayout } from '@/components/records-layout'
import { VinylHeader } from '@/components/vinyl-header'
import { mimir } from '@/server/mimir'
import type { Sharing, VinylFolder, VinylRecord } from '@/types'
import { SETTINGS_COOKIE } from '@/utilities/collection-settings'

/**
 * The page reads the session before it renders. The route blocks, so that a
 * guest goes to the sign-in and does not see the page first.
 */
export const instant = false

/** Props for {@link StoredCollection}: the reads of the collection. */
type StoredCollectionProps = {
	records: Promise<VinylRecord[] | undefined>
	folders: Promise<VinylFolder[] | undefined>
	sharing: Promise<Sharing | undefined>
}

/** The records and the folders of the user, once their reads answer. */
async function StoredCollection({ records, folders, sharing }: StoredCollectionProps) {
	const link = await sharing

	return (
		<Collection
			records={seed((await records) ?? [])}
			folders={seed((await folders) ?? [])}
			sharing={link && seed(link)}
		/>
	)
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
 * The reads of the collection start with the check of the session
 * and do not wait for it, because the gateway checks the session of each read
 * itself. The header does not wait for the records, which show a loading grid in their place.
 */
export default async function Page() {
	const records = requireGateway('/api/vinyl', () => mimir.GET('/api/vinyl'))

	const folders = requireGateway('/api/vinyl/folders', () => mimir.GET('/api/vinyl/folders'))

	const sharing = requireGateway('/api/vinyl/collection', () => mimir.GET('/api/vinyl/collection'))

	// The redirect of an ended session leaves the reads with no reader, and Node
	// reports a refused promise that nothing reads.
	for (const read of [records, folders, sharing]) read.catch(() => {})

	const { user } = await requireSession()

	const settings = (await cookies()).get(SETTINGS_COOKIE)?.value

	return (
		<CollectionSettingsProvider cookie={settings}>
			<FolderActionsProvider>
				<RecordFinderProvider>
					<ImportProvider>
						<RecordsLayout header={<VinylHeader user={user} />}>
							<Suspense fallback={<LoadingCollection />}>
								<StoredCollection records={records} folders={folders} sharing={sharing} />
							</Suspense>
						</RecordsLayout>
					</ImportProvider>
				</RecordFinderProvider>
			</FolderActionsProvider>
		</CollectionSettingsProvider>
	)
}
