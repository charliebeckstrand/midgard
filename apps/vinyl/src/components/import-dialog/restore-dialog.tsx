'use client'

import { Trash } from 'lucide-react'
import { useId } from 'react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { useConfirm } from 'ui/confirm'
import { DateTime } from 'ui/date-time'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { Icon } from 'ui/icon'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { UNDO_TIME, useUndoToast } from '../../hooks/use-undo-toast'
import {
	useRemoveSnapshot,
	useRestoreSnapshot,
	useSnapshots,
} from '../../queries/snapshots-queries'
import type { VinylSnapshot } from '../../types'
import { formatRecordCount } from '../../utilities/record-count'
import { succeeds } from '../../utilities/succeeds'
import { useCollectionSettings } from '../collection-settings'
import { LoadingGrid } from '../loading-grid'

/**
 * The day and the time of a snapshot, because one day can have more than one.
 * It has no year, because a row on a phone has no room for it beside the two buttons.
 */
const SAVED_AT = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } as const

/** The day and the time of a snapshot, in the row and in the two questions. */
function SavedAt({ snapshot }: { snapshot: VinylSnapshot }) {
	return <DateTime value={snapshot.createdAt} format={SAVED_AT} />
}

/** Props for {@link SnapshotRow}. */
type SnapshotRowProps = {
	snapshot: VinylSnapshot
	/** The snapshot that a restore puts back now, if one runs. */
	restoring: VinylSnapshot | undefined
	/** The snapshot that a deletion removes now, if one runs. */
	deleting: VinylSnapshot | undefined
	onRestore: () => void
	onDelete: () => void
}

/** One snapshot, with the buttons that put it back and delete it. The name of each button has the time, because each row has the same two. */
function SnapshotRow({ snapshot, restoring, deleting, onRestore, onDelete }: SnapshotRowProps) {
	const id = useId()

	const busy = restoring !== undefined || deleting !== undefined

	return (
		<ListItem
			suffix={
				<Flex align="center" gap="sm">
					<Button
						id={`${id}-restore`}
						variant="plain"
						aria-labelledby={`${id}-restore ${id}-time`}
						loading={restoring?.id === snapshot.id}
						disabled={busy}
						onClick={onRestore}
					>
						Restore
					</Button>

					<Button
						id={`${id}-delete`}
						variant="plain"
						color="red"
						aria-label="Delete"
						aria-labelledby={`${id}-delete ${id}-time`}
						loading={deleting?.id === snapshot.id}
						disabled={busy}
						onClick={onDelete}
					>
						<Icon icon={<Trash />} />
					</Button>
				</Flex>
			}
		>
			<div className="flex min-w-0 flex-col">
				<ListLabel id={`${id}-time`}>
					<SavedAt snapshot={snapshot} />
				</ListLabel>

				<ListDescription>{formatRecordCount(snapshot.recordCount)}</ListDescription>
			</div>
		</ListItem>
	)
}

/** Props for {@link SnapshotList}. */
type SnapshotListProps = Pick<SnapshotRowProps, 'restoring' | 'deleting'> & {
	query: ReturnType<typeof useSnapshots>
	onRestore: (snapshot: VinylSnapshot) => void
	onDelete: (snapshot: VinylSnapshot) => void
}

/** The snapshots, or why there are none. */
function SnapshotList({
	query: { data, isError },
	restoring,
	deleting,
	onRestore,
	onDelete,
}: SnapshotListProps) {
	const { settings, changeSettings } = useCollectionSettings()

	if (data === undefined) {
		return isError ? (
			<Text role="status" tone="muted">
				Couldn't load the snapshots.
			</Text>
		) : (
			<LoadingGrid label="Loading snapshots" />
		)
	}

	if (data.length === 0) {
		return <Text tone="muted">No snapshots yet. The next import saves one.</Text>
	}

	return (
		// The gap is that of the header above the note.
		<Stack gap="lg">
			<Alert
				severity="info"
				description="Your collection is saved before an import or a restore."
				closable
				open={settings.snapshotNote}
				onOpenChange={(snapshotNote) => changeSettings({ snapshotNote })}
			/>

			<List
				variant="bare"
				items={data}
				getKey={({ id }) => id}
				keepFocusOnRemove
				aria-label="Snapshots"
			>
				{(snapshot) => (
					<SnapshotRow
						snapshot={snapshot}
						restoring={restoring}
						deleting={deleting}
						onRestore={() => onRestore(snapshot)}
						onDelete={() => onDelete(snapshot)}
					/>
				)}
			</List>
		</Stack>
	)
}

/** Props for {@link RestoreDialog}. */
export type RestoreDialogProps = {
	open: boolean
	onClose: () => void
}

/**
 * The dialog that puts the collection back as it was before an import, and that
 * deletes a snapshot. It asks before each one. The toast takes a restore back,
 * and nothing takes a deletion back. The snapshots load with this component and
 * not with the open dialog, so the dialog opens at its height.
 */
export function RestoreDialog({ open, onClose }: RestoreDialogProps) {
	const query = useSnapshots()

	const { mutate, mutateAsync, isPending, variables } = useRestoreSnapshot()

	const remove = useRemoveSnapshot()

	const confirm = useConfirm()

	const showUndo = useUndoToast()

	const restore = async (snapshot: VinylSnapshot) => {
		const confirmed = await confirm({
			title: (
				<>
					Restore your collection to <SavedAt snapshot={snapshot} />?
				</>
			),
			confirm: { label: 'Restore' },
		})

		if (!confirmed) return

		mutate(snapshot, {
			onSuccess: (replaced) => {
				onClose()

				showUndo({
					title: 'Collection restored',
					severity: 'success',
					duration: UNDO_TIME,
					undo: () => succeeds(mutateAsync(replaced)),
				})
			},
		})
	}

	const deleteSnapshot = async (snapshot: VinylSnapshot) => {
		const confirmed = await confirm({
			title: (
				<>
					Delete the snapshot of <SavedAt snapshot={snapshot} />?
				</>
			),
			confirm: { label: 'Delete', color: 'red' },
		})

		if (confirmed) remove.mutate(snapshot)
	}

	return (
		<Dialog open={open} onOpenChange={(next) => next || onClose()}>
			<DialogPanel width="sm" footer={false}>
				<DialogHeader closable>
					<DialogTitle>Restore</DialogTitle>
				</DialogHeader>

				<DialogBody>
					<SnapshotList
						query={query}
						restoring={isPending ? variables : undefined}
						deleting={remove.isPending ? remove.variables : undefined}
						onRestore={(snapshot) => void restore(snapshot)}
						onDelete={(snapshot) => void deleteSnapshot(snapshot)}
					/>
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
