'use client'

import { FolderInput, Trash } from 'lucide-react'
import { div as MotionDiv } from 'motion/react-m'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuTrigger } from 'ui/menu'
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

/** Under the screen: twice its height hides the card with its space and its shadow. */
const HIDDEN = { y: '200%' }

const SHOWN = { y: 0 }

/** Props for {@link SelectionBar}. */
export type SelectionBarProps = {
	selection: RecordSelection
	/** How many records the page shows. */
	total: number
	/** The page shows the Grid, and not the covers. */
	inGrid: boolean
	/** Ends the selection. It also fires after the records move or go. */
	onClear: () => void
}

/**
 * The card at the bottom of the page while the user selects records: the covers
 * of the first ones, and what to do with them all. The bar at the top stays as
 * it is. The card slides in and out in an `AnimatePresence` under a `MotionRoot`.
 */
export function SelectionBar({ selection, total, inGrid, onClear }: SelectionBarProps) {
	const { records, picked } = selection

	const askToRemove = useAskToRemove()

	const { mutateAsync: remove, isPending: removing } = useRemoveRecords()

	const none = records.length === 0

	const removeAll = async () => {
		if (!(await askToRemove(records))) return

		await remove(records.map(({ id }) => id)).then(onClear, () => {})
	}

	return (
		<MotionDiv
			initial={HIDDEN}
			animate={SHOWN}
			exit={HIDDEN}
			transition={{ type: 'spring', duration: 0.4, bounce: 0 }}
			className="fixed inset-x-3 bottom-[max(--spacing(5),env(safe-area-inset-bottom))] z-10 mx-auto max-w-md"
		>
			<Flex
				role="group"
				aria-label={`${formatRecordCount(records.length)} selected`}
				justify="between"
				align="center"
				gap="md"
				className="min-h-18 rounded-2xl border border-zinc-950/10 bg-white px-4 py-3.5 shadow-xl dark:border-white/10 dark:bg-zinc-800"
			>
				{none ? (
					<Text tone="muted">Tap to select</Text>
				) : (
					<CoverStack records={picked} total={total} inGrid={inGrid} />
				)}

				<Flex
					align="center"
					gap="lg"
					className="density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
				>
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

					<RecordsMenu title="Selected records" records={records} disabled={none} />

					<Divider orientation="vertical" className="h-6 self-center" />

					<Button variant="flush" color="inherit" onClick={onClear}>
						Done
					</Button>
				</Flex>
			</Flex>
		</MotionDiv>
	)
}
