'use client'

import { Check } from 'lucide-react'
import { inPlaceClick } from 'shared/in-place-click'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Link } from 'ui/link'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useOpenFolder } from '../../hooks/use-open-folder'
import {
	useAddRecord,
	useHeldRecords,
	useIsAdding,
	useRemoveRecords,
} from '../../queries/records-queries'
import type { VinylRecord } from '../../types'

/** Props for {@link AddRecord}. */
export type AddRecordProps = {
	/** The id of the album. */
	albumId: string
	/** The id of the pressing that shows. */
	pressingId?: string
	/** Fires with the stored record. */
	onAdded?: (record: VinylRecord) => void
	/** Fires with the id of the record of the collection that the reader opens. */
	onOpenRecord: (id: string) => void
}

/**
 * Adds the pressing to the collection with one press, and then takes it back
 * with Undo. A user can own two copies, so a pressing that the collection holds
 * can go in again. It goes into the folder that the page shows. Before the press,
 * a link leads to the copy of the user, also when it is another pressing of the album.
 *
 * The press does not wait for the pressing to load. The button then shows a
 * loader until the record is in, also when the reader leaves the album and comes
 * back.
 */
export function AddRecord({ albumId, pressingId, onAdded, onOpenRecord }: AddRecordProps) {
	const add = useAddRecord()

	const isAdding = useIsAdding(pressingId)

	const remove = useRemoveRecords()

	const held = useHeldRecords()

	const { recordHref } = useCollectionAddress()

	const folderId = useOpenFolder()

	const copies = held?.filter((record) => record.releaseId === pressingId) ?? []

	const owned = copies[0] ?? held?.find((record) => record.albumId === albumId)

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
					owned && (
						<Link
							href={recordHref(owned.id)}
							onClick={inPlaceClick(() => onOpenRecord(owned.id))}
							underline
						>
							{copies.length > 0 ? 'In your collection' : 'You own another'}
						</Link>
					)
				)}
			</Text>

			{/* One button for the two, so the focus stays on it after the press. */}
			<Button
				variant={added ? 'plain' : 'solid'}
				loading={isAdding || remove.isPending}
				disabled={pressingId === undefined}
				onClick={() => {
					if (added) remove.mutate([added])
					else if (pressingId)
						add.mutate(
							{ releaseId: pressingId, folderId },
							{ onSuccess: (record) => onAdded?.(record) },
						)
				}}
			>
				{added ? 'Undo' : copies.length > 0 ? 'Add another' : 'Add to collection'}
			</Button>
		</Flex>
	)
}
