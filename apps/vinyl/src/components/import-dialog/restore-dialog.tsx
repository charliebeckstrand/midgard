'use client'

import { useId } from 'react'
import { Button } from 'ui/button'
import { DateTime } from 'ui/date-time'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { UNDO_TIME, useUndoToast } from '../../hooks/use-undo-toast'
import { useRestoreSnapshot, useSnapshots } from '../../queries/snapshots-queries'
import type { VinylSnapshot } from '../../types'
import { formatRecordCount } from '../../utilities/record-count'
import { succeeds } from '../../utilities/succeeds'
import { LoadingGrid } from '../loading-grid'

/** The day and the time of a snapshot, because one day can have more than one. */
const SAVED_AT = { dateStyle: 'medium', timeStyle: 'short' } as const

/** Props for {@link SnapshotRow}. */
type SnapshotRowProps = {
	snapshot: VinylSnapshot
	/** The snapshot that a restore puts back now, if one runs. */
	restoring: VinylSnapshot | undefined
	onRestore: () => void
}

/** One snapshot, with the button that puts it back. The name of the button has the time, because each row has the same text on it. */
function SnapshotRow({ snapshot, restoring, onRestore }: SnapshotRowProps) {
	const id = useId()

	return (
		<ListItem
			suffix={
				<Button
					id={`${id}-restore`}
					variant="soft"
					aria-labelledby={`${id}-restore ${id}-time`}
					loading={restoring?.id === snapshot.id}
					disabled={restoring !== undefined}
					onClick={onRestore}
				>
					Restore
				</Button>
			}
		>
			<div className="flex min-w-0 flex-col">
				<ListLabel id={`${id}-time`}>
					<DateTime value={snapshot.createdAt} format={SAVED_AT} />
				</ListLabel>

				<ListDescription>{formatRecordCount(snapshot.recordCount)}</ListDescription>
			</div>
		</ListItem>
	)
}

/** Props for {@link SnapshotList}. */
type SnapshotListProps = Pick<SnapshotRowProps, 'restoring'> & {
	query: ReturnType<typeof useSnapshots>
	onRestore: (snapshot: VinylSnapshot) => void
}

/** The snapshots, or why there are none. */
function SnapshotList({ query: { data, isError }, restoring, onRestore }: SnapshotListProps) {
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
		<Stack gap="md">
			<Text tone="muted">Saved before each import and restore.</Text>

			<List variant="plain" items={data} getKey={({ id }) => id} aria-label="Snapshots">
				{(snapshot) => (
					<SnapshotRow
						snapshot={snapshot}
						restoring={restoring}
						onRestore={() => onRestore(snapshot)}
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
 * The dialog that puts the collection back as it was before an import. The
 * toast takes the restore back too. The snapshots load with this component and
 * not with the open dialog, so the dialog opens at its height.
 */
export function RestoreDialog({ open, onClose }: RestoreDialogProps) {
	const query = useSnapshots()

	const { mutate, mutateAsync, isPending, variables } = useRestoreSnapshot()

	const showUndo = useUndoToast()

	const restore = (snapshot: VinylSnapshot) =>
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
						onRestore={restore}
					/>
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
