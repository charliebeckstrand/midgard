'use client'

import { FolderInput, ListChecks, Trash } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from 'ui/menu'
import { Divider } from 'ui/structure/divider'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useAskToRemove } from '../../hooks/use-ask-to-remove'
import type { RecordSelection } from '../../hooks/use-record-selection'
import { useRemoveRecords } from '../../queries/records-queries'
import { formatRecordCount } from '../../utilities/record-count'
import { MoveItems } from '../folder-items'
import { RecordsMenu } from '../records-menu'
import { CoverStack } from './cover-stack'

/** Props for {@link SelectionBar}. */
export type SelectionBarProps = {
	selection: RecordSelection
	/** How many records the user can select. */
	total: number
	onSelectAll: () => void
	/** Ends the selection. It also fires after the records move or go. */
	onClear: () => void
}

/**
 * The card at the bottom of the page while the user selects records: the covers
 * of the last ones, and what to do with them all. The bar at the top stays as
 * it is, so nothing moves when the selection starts.
 */
export function SelectionBar({ selection, total, onSelectAll, onClear }: SelectionBarProps) {
	const { records, picked } = selection

	const askToRemove = useAskToRemove()

	const { mutateAsync: remove, isPending: removing } = useRemoveRecords()

	const none = records.length === 0

	const removeAll = async () => {
		if (!(await askToRemove(records))) return

		await remove(records.map(({ id }) => id)).then(onClear, () => {})
	}

	return (
		<Flex
			role="group"
			aria-label="Selected records"
			justify="between"
			align="center"
			gap="md"
			className="fixed inset-x-3 bottom-[max(--spacing(5),env(safe-area-inset-bottom))] z-10 mx-auto min-h-18 max-w-md rounded-2xl border border-zinc-950/10 bg-white px-4 py-3.5 shadow-xl duration-200 ease-out motion-safe:transition-all motion-safe:starting:translate-y-6 motion-safe:starting:opacity-0 dark:border-white/10 dark:bg-zinc-800"
		>
			<span role="status" className="sr-only">
				{formatRecordCount(records.length)} selected
			</span>

			{none ? <Text tone="muted">Tap to select</Text> : <CoverStack records={picked} />}

			<Flex align="center" gap="lg">
				<Menu placement="top-end">
					<MenuTrigger>
						<Button variant="flush" color="inherit" aria-label="Move" disabled={none}>
							<Icon icon={<FolderInput />} />

							<span className="max-sm:hidden">Move</span>
						</Button>
					</MenuTrigger>

					<MenuContent title={`Move ${formatRecordCount(records.length)}`}>
						<MoveItems records={records} onMoved={onClear} />
					</MenuContent>
				</Menu>

				<Button
					variant="flush"
					color="red"
					aria-label="Remove"
					disabled={none}
					loading={removing}
					onClick={() => void removeAll()}
				>
					<Icon icon={<Trash />} />

					<span className="max-sm:hidden">Remove</span>
				</Button>

				<RecordsMenu title="Selected records" records={records}>
					<MenuItem onAction={onSelectAll}>
						<Icon icon={<ListChecks />} />
						<MenuLabel>Select all ({total})</MenuLabel>
					</MenuItem>
				</RecordsMenu>

				<Divider orientation="vertical" className="h-6 self-center" />

				<Button variant="flush" color="inherit" onClick={onClear}>
					Done
				</Button>
			</Flex>
		</Flex>
	)
}
