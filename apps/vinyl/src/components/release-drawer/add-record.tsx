'use client'

import { Check } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useOpenFolder } from '../../hooks/use-open-folder'
import { useAddRecord, useHeldRecords, useRemoveRecords } from '../../queries/records-queries'
import type { Release, VinylRecord } from '../../types'
import { releaseDraft } from '../../utilities/release-draft'

/** Props for {@link AddRecord}. */
export type AddRecordProps = {
	/** The id of the pressing that the drawer shows. */
	pressingId?: string
	/** The pressing with its tracks, once it loads. */
	release?: Release
	/** Fires with the stored record. */
	onAdded?: (record: VinylRecord) => void
}

/**
 * Adds the pressing to the collection with one press, and then takes it back
 * with Undo. A user can own two copies, so a pressing that the collection holds
 * can go in again. It goes into the folder that the page shows.
 */
export function AddRecord({ pressingId, release, onAdded }: AddRecordProps) {
	const add = useAddRecord()

	const remove = useRemoveRecords()

	const held = useHeldRecords()

	const folderId = useOpenFolder()

	const copies = held?.filter((record) => record.releaseId === pressingId) ?? []

	const added = copies.find((record) => record.id === add.data?.id)

	return (
		<Flex justify="between" align="center" gap="md" full>
			<Text as="div" role="status" tone={added ? 'success' : 'default'}>
				{added ? (
					<Flex align="center" gap="sm">
						<Icon icon={<Check />} />
						Added
					</Flex>
				) : (
					copies.length > 0 && 'In your collection'
				)}
			</Text>

			{/* One button for the two, so the focus stays on it after the press. */}
			<Button
				variant={added ? 'plain' : 'solid'}
				loading={add.isPending || remove.isPending}
				// An add before the page has its list has no list to go into.
				disabled={release === undefined || held === undefined}
				onClick={() => {
					if (added) remove.mutate([added.id])
					else if (release)
						add.mutate(
							{ ...releaseDraft(release), folderId },
							{ onSuccess: (record) => onAdded?.(record) },
						)
				}}
			>
				{added ? 'Undo' : copies.length > 0 ? 'Add another' : 'Add to collection'}
			</Button>
		</Flex>
	)
}
