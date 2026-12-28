import { requireGateway, requireSession } from 'auth'
import { cookies } from 'next/headers'
import { seed } from 'shared/queries'
import { Collection } from '@/components/collection'
import { CollectionSettingsProvider } from '@/components/collection-settings'
import { FolderActionsProvider } from '@/components/folder-actions'
import { ImportProvider } from '@/components/import-dialog'
import { RecordFinderProvider } from '@/components/record-finder'
import { RecordsLayout } from '@/components/records-layout'
import { VinylHeader } from '@/components/vinyl-header'
import { ServerListsProvider } from '@/hooks/use-server-lists'
import { mimir } from '@/server/mimir'
import { SETTINGS_COOKIE } from '@/utilities/collection-settings'

/**
 * The page reads the session and the collection before it renders. The route
 * blocks, so that a guest goes to the sign-in and does not see the page first,
 * and the first paint of the user is the settled page.
 */
export const instant = false

/**
 * The collection of the signed-in user. A guest goes to `/login`.
 *
 * The reads of the collection start with the check of the session
 * and do not wait for it, because the gateway checks the session of each read
 * itself.
 *
 * The page has no Suspense boundary. A boundary sends its content after the
 * shell, in a hidden segment, and React shows the segment in a later frame.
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

	const storedRecords = seed((await records) ?? [])

	const storedFolders = seed((await folders) ?? [])

	const link = await sharing

	return (
		<ServerListsProvider records={storedRecords} folders={storedFolders}>
			<CollectionSettingsProvider cookie={settings}>
				<FolderActionsProvider>
					<RecordFinderProvider>
						<ImportProvider>
							<RecordsLayout header={<VinylHeader user={user} />}>
								<Collection
									records={storedRecords}
									folders={storedFolders}
									sharing={link && seed(link)}
								/>
							</RecordsLayout>
						</ImportProvider>
					</RecordFinderProvider>
				</FolderActionsProvider>
			</CollectionSettingsProvider>
		</ServerListsProvider>
	)
}
