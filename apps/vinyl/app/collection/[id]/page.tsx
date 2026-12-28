import { getSession } from 'auth'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { seed } from 'shared/queries'
import { Collection } from '@/components/collection'
import { CollectionSettingsProvider } from '@/components/collection-settings'
import { RecordFinderProvider } from '@/components/record-finder'
import { RecordsLayout } from '@/components/records-layout'
import { VinylHeader } from '@/components/vinyl-header'
import { ServerListsProvider } from '@/hooks/use-server-lists'
import { SharedCollectionProvider } from '@/hooks/use-shared-id'
import { readSharedCollection } from '@/server/collection'
import { SETTINGS_COOKIE } from '@/utilities/collection-settings'

export const metadata: Metadata = {
	title: 'Record collection',
	description: 'A record collection.',
	// The link is for the people whom the owner gives it to, so no search engine lists it.
	robots: { index: false },
}

/**
 * The page reads the collection before it renders, so a link that shows none has
 * only the "not found" page. Next has sent the status by then, and it is `200`.
 */
export const instant = false

/**
 * The collection that its owner shares by a link. It only reads, and needs no
 * session. The owner sees it as each visitor does.
 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params

	const [stored, session, jar] = await Promise.all([
		readSharedCollection(id),
		getSession(),
		cookies(),
	])

	if (stored === undefined) notFound()

	const records = seed(stored.records)

	const folders = seed(stored.folders)

	return (
		<SharedCollectionProvider id={id}>
			<ServerListsProvider records={records} folders={folders}>
				<CollectionSettingsProvider cookie={jar.get(SETTINGS_COOKIE)?.value}>
					<RecordFinderProvider>
						<RecordsLayout header={<VinylHeader user={session?.user} />}>
							<Collection records={records} folders={folders} />
						</RecordsLayout>
					</RecordFinderProvider>
				</CollectionSettingsProvider>
			</ServerListsProvider>
		</SharedCollectionProvider>
	)
}
