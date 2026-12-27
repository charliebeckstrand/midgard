'use client'

import type { Seed } from 'shared/queries'
import { useOpenRecord } from '../../hooks/use-open-record'
import { useRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { EmptyCollection } from '../empty-collection'
import { RecordDrawer } from '../record-drawer'
import { RecordWall } from '../record-wall'

/** Props for {@link Collection}. */
export type CollectionProps = {
	/** The records that the page read on the server. */
	initial: Seed<VinylRecord[]>
}

/** The records of the user as a wall of covers, and the drawer of the one that the address opens. */
export function Collection({ initial }: CollectionProps) {
	const { data: records } = useRecords(initial)

	const { openId, recordHref, openRecord, closeRecord } = useOpenRecord()

	if (records.length === 0) return <EmptyCollection />

	return (
		<>
			<RecordWall records={records} recordHref={recordHref} onOpen={openRecord} />

			<RecordDrawer record={records.find((record) => record.id === openId)} onClose={closeRecord} />
		</>
	)
}
