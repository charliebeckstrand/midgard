import type { User } from 'auth'
import { getSession, requireSession } from 'auth'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { seed } from 'shared/queries'
import { Collection } from '@/components/collection'
import { CollectionSettingsProvider } from '@/components/collection-settings'
import { DiscogsNotice } from '@/components/discogs-notice'
import { FolderActionsProvider } from '@/components/folder-actions'
import { RecordFinderProvider } from '@/components/record-finder'
import { RecordsLayout } from '@/components/records-layout'
import { VinylHeader } from '@/components/vinyl-header'
import { CoversInViewProvider } from '@/hooks/use-covers-in-view'
import { ServerListsProvider } from '@/hooks/use-server-lists'
import { SharedCollectionProvider } from '@/hooks/use-shared-id'
import type { CollectionLists, OwnCollection } from '@/server/collection'
import { readOwnCollection, readSharedCollection } from '@/server/collection'
import { SETTINGS_COOKIE } from '@/utilities/collection-settings'
import { COVERS_COOKIE } from '@/utilities/covers-cookie'
import { ALL_RECORDS } from '@/utilities/folders'
import type { Query } from '@/utilities/with-query'
import { withQuery } from '@/utilities/with-query'

/** Props of the page. */
type PageProps = {
	params: Promise<{ id: string }>
	searchParams: Promise<Query>
}

/** A visitor has the title of the page. The title for the owner is the name of the app alone. */
export async function generateMetadata({ params }: Pick<PageProps, 'params'>): Promise<Metadata> {
	const { id } = await params

	const own = await readOwnCollection(id)

	return {
		title: own ? { absolute: 'Vinyl' } : ALL_RECORDS,
		description: own ? 'Your record collection.' : 'A record collection.',
		// The link is for the people whom the owner gives it to, so no search engine lists it.
		robots: { index: false },
	}
}

/**
 * The page reads the collection before it renders, so the first paint is the
 * settled page, and a link that shows none has only the "not found" page. Next
 * has sent the status by then, and it is `200`.
 */
export const instant = false

/** Props for {@link LastView}. */
type LastViewProps = {
	/** The cookies of the request. */
	stored: Awaited<ReturnType<typeof cookies>>
	children: ReactNode
}

/** Gives the page its settings and its covers in view, as the reader left them. */
function LastView({ stored, children }: LastViewProps) {
	return (
		<CollectionSettingsProvider cookie={stored.get(SETTINGS_COOKIE)?.value}>
			<CoversInViewProvider cookie={stored.get(COVERS_COOKIE)?.value}>
				{children}
			</CoversInViewProvider>
		</CollectionSettingsProvider>
	)
}

/** The collection as its owner sees it: the whole app. */
function OwnPage({ id, own }: { id: string; own: OwnCollection }) {
	const { records, folders } = own

	return (
		<ServerListsProvider records={records} folders={folders}>
			<FolderActionsProvider>
				<RecordFinderProvider>
					<RecordsLayout header={<VinylHeader user={own.user} />}>
						<Collection records={records} folders={folders} shareId={id} />

						<DiscogsNotice />
					</RecordsLayout>
				</RecordFinderProvider>
			</FolderActionsProvider>
		</ServerListsProvider>
	)
}

/** Props for {@link SharedPage}. */
type SharedPageProps = {
	id: string
	shared: CollectionLists
	/** The reader, or none for a guest. */
	user: User | undefined
}

/** The collection as each other reader sees it: it only reads, and needs no session. */
function SharedPage({ id, shared, user }: SharedPageProps) {
	const records = seed(shared.records)

	const folders = seed(shared.folders)

	return (
		<SharedCollectionProvider id={id}>
			<ServerListsProvider records={records} folders={folders}>
				<RecordFinderProvider>
					<RecordsLayout header={<VinylHeader user={user} />}>
						<Collection records={records} folders={folders} />

						<DiscogsNotice />
					</RecordsLayout>
				</RecordFinderProvider>
			</ServerListsProvider>
		</SharedCollectionProvider>
	)
}

/**
 * The page of one collection, at the same address for its owner and for the
 * people whom the owner gives the link to. At the address of no collection, a
 * guest goes to the sign-in, and another reader sees "not found".
 *
 * The page has no Suspense boundary. A boundary sends its content after the
 * shell, in a hidden segment, and React shows the segment in a later frame.
 */
export default async function Page({ params, searchParams }: PageProps) {
	const { id } = await params

	const stored = await cookies()

	const own = await readOwnCollection(id)

	if (own) {
		return (
			<LastView stored={stored}>
				<OwnPage id={id} own={own} />
			</LastView>
		)
	}

	const [shared, session] = await Promise.all([readSharedCollection(id), getSession()])

	if (shared === undefined) {
		await requireSession(withQuery(`/collection/${id}`, await searchParams))

		notFound()
	}

	return (
		<LastView stored={stored}>
			<SharedPage id={id} shared={shared} user={session?.user} />
		</LastView>
	)
}
