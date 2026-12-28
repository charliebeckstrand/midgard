'use client'

import { Ellipsis, FolderInput, ListChecks, Trash, X } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from 'ui/menu'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useAskToRemove } from '../../hooks/use-ask-to-remove'
import { useRemoveRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { formatRecordCount } from '../../utilities/record-count'
import { MoveItems } from '../folder-items'

/** Props for {@link SelectionBar}. */
export type SelectionBarProps = {
	/** The selected records. */
	records: readonly VinylRecord[]
	/** How many records the user can select. */
	total: number
	onSelectAll: () => void
	/** Ends the selection. It also fires after the records move or go. */
	onClear: () => void
}

/**
 * The bar over {@link CollectionBar} while the user selects records:
 * how many there are, and what to do with them. The header of the Grid selects
 * each row on a wide screen, and a phone has no header, so the bar does it there.
 */
export function SelectionBar({ records, total, onSelectAll, onClear }: SelectionBarProps) {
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
			className="px-6 pt-2 pb-4"
		>
			<Flex align="center" gap="md">
				<Button variant="flush" aria-label="Clear selection" onClick={onClear}>
					<Icon icon={<X />} />
				</Button>

				<Text>{records.length} selected</Text>
			</Flex>

			<Flex align="center" gap="lg">
				<Menu placement="bottom-end">
					<MenuTrigger>
						<Button variant="flush" aria-label="Move" disabled={none}>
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

				<Menu placement="bottom-end">
					<MenuTrigger>
						<Button variant="flush" aria-label="More" className="sm:hidden">
							<Icon icon={<Ellipsis />} />
						</Button>
					</MenuTrigger>

					<MenuContent title={`${records.length} selected`}>
						<MenuItem onAction={onSelectAll}>
							<Icon icon={<ListChecks />} />
							<MenuLabel>Select all ({total})</MenuLabel>
						</MenuItem>
					</MenuContent>
				</Menu>
			</Flex>
		</Flex>
	)
}
