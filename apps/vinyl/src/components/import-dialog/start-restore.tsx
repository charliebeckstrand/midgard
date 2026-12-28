'use client'

import { Button } from 'ui/button'
import { useSnapshots } from '../../queries/snapshots-queries'
import { useRestorePress } from './context'

/** The restore in a collection with no record, for a user with a snapshot that has some. It keeps its place, so the page does not move when it shows. */
export function StartRestore() {
	const { data: snapshots } = useSnapshots()

	const hasRecords = snapshots?.some(({ recordCount }) => recordCount > 0)

	return (
		<Button variant="plain" className={hasRecords ? undefined : 'invisible'} {...useRestorePress()}>
			Restore
		</Button>
	)
}
