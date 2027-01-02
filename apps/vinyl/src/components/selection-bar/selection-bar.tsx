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
import { CoverStack } from './cover-stack'

/** Under the screen: the move passes the foot under the card, with the safe area of an iPhone. */
const HIDDEN = { y: '250%' }

const SHOWN = { y: 0 }

/** Props for {@link SelectionBar}. */
export type SelectionBarProps = {
	selection: RecordSelection
	/** How many records the page shows. */
	total: number
	/** The page shows the list, and not the wall. */
	inList: boolean
	/** Ends the selection. It also fires after the records move or go. */
	onClear: () => void
}

/**
 * The card at the bottom of the page while the user selects records: the covers
 * of the first ones, and what to do with them all. With no record selected, it has
 * only the way out. It stands on the foot of the page, so the filter stays in reach.
 * The card slides in and out in an `AnimatePresence` under a `MotionRoot`.
 */
export function SelectionBar({ selection, total, inList, onClear }: SelectionBarProps) {
	const { records, picked } = selection

	const askToRemove = useAskToRemove()

	const { mutateAsync: remove, isPending: removing } = useRemoveRecords()

	const none = records.length === 0

	const removeAll = async () => {
		if (!(await askToRemove(records))) return

		await remove(records).then(onClear, () => {})
	}

	return (
		<MotionDiv
			initial={HIDDEN}
			animate={SHOWN}
			exit={HIDDEN}
			transition={{ type: 'spring', duration: 0.4, bounce: 0 }}
			// The offset is the height of the foot, so the card stands on it.
			className="fixed inset-x-3 bottom-[calc(--spacing(10)+max(--spacing(4),env(safe-area-inset-bottom)))] z-10 mx-auto max-w-md"
		>
			<Flex
				role="group"
				aria-label={`${formatRecordCount(records.length)} selected`}
				justify="between"
				align="center"
				gap="md"
				className="h-18 rounded-2xl border border-zinc-950/10 bg-white px-4 shadow-xl dark:border-white/10 dark:bg-zinc-800"
			>
				{none ? (
					<Text tone="muted">Select an item</Text>
				) : (
					<CoverStack records={picked} total={total} inList={inList} />
				)}

				<Flex
					align="center"
					gap="lg"
					className="density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
				>
					{!none && (
						<>
							<Menu placement="top-end">
								<MenuTrigger>
									<Button variant="flush" aria-label="Move">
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
								loading={removing}
								onClick={() => void removeAll()}
							>
								<Icon icon={<Trash />} />

								<span className="max-sm:hidden">Remove</span>
							</Button>

							<Divider orientation="vertical" className="h-6 self-center" />
						</>
					)}

					<Button variant="flush" onClick={onClear}>
						Done
					</Button>
				</Flex>
			</Flex>
		</MotionDiv>
	)
}
