'use client'

import { useConfirm } from 'ui/confirm'
import type { VinylRecord } from '../types'
import { formatRecordCount } from '../utilities/record-count'

/** Asks before records go for good, and gives the answer of the user. */
export function useAskToRemove() {
	const confirm = useConfirm()

	return (records: readonly VinylRecord[]) => {
		const [first, ...others] = records

		return confirm({
			title:
				first && others.length === 0
					? `Remove "${first.title}"?`
					: `Remove ${formatRecordCount(records.length)}?`,
			description:
				records.length === 1
					? 'Its photos, notes, and rating go too.'
					: 'Their photos, notes, and ratings go too.',
			confirm: { label: 'Remove', color: 'red' },
		})
	}
}
