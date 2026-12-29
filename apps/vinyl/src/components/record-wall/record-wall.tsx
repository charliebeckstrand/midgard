'use client'

import { Fragment, memo } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { inPlaceClick } from 'shared/in-place-click'
import { cn } from 'ui/core'
import { Link } from 'ui/link'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { RecordSelection } from '../../hooks/use-record-selection'
import type { VinylRecord } from '../../types'
import type { RecordSection } from '../../utilities/record-sections'
import { CoverArt } from '../cover-art'
import { PickMark } from '../pick-mark'

/**
 * How many covers load before the others: those that a phone shows first, and the
 * first row of most wide screens. More would hold back the code of the page.
 */
const FIRST_COVERS = 6

/** Props for {@link RecordCard}. */
type RecordCardProps = {
	record: VinylRecord
	/** The place of the record on the wall, from 0. */
	index: number
	/** The address that opens the record. */
	href: string
	picked: boolean
	/** The user selects, so a press selects the record, and does not open it. */
	selecting: boolean
	onOpen: (id: string) => void
	/** Selects the record, or lets go of it. A shared page has none. */
	onToggle?: (id: string) => void
}

/**
 * One cover of the wall. While the user selects, the memo limits the render
 * of a press to its own cover, because a large collection has many.
 */
const RecordCard = memo(function RecordCard({
	record,
	index,
	href,
	picked,
	selecting,
	onOpen,
	onToggle,
}: RecordCardProps) {
	const { id, title, artist, cover } = record

	return (
		<div
			data-row-index={index}
			// The page keeps the focus clear of the header. The margins of the link and of the
			// circle keep it clear of the bar under the header, and of the foot of the page. The
			// margin of the card does the same for the bar when the page scrolls to the card.
			className="group relative min-w-0 scroll-mt-24 *:scroll-mt-24 *:scroll-mb-14"
		>
			<Link
				href={href}
				onClick={inPlaceClick(() => (selecting ? onToggle?.(id) : onOpen(id)))}
				// A long press selects the record, so it must not lift the link.
				draggable={false}
				className="block"
			>
				<Stack gap="sm">
					<CoverArt
						src={cover?.url}
						eager={index < FIRST_COVERS}
						picked={picked}
						className="aspect-square w-full"
					/>

					<div>
						<Text as="div" className="truncate font-medium">
							{title}
						</Text>

						<Text as="div" tone="muted" className="truncate">
							{artist}
						</Text>
					</div>
				</Stack>
			</Link>

			{onToggle && (
				<button
					type="button"
					aria-pressed={picked}
					aria-label={`Select ${title}`}
					onClick={({ nativeEvent }) => {
						// On a laptop with a touch screen, a finger does not see the circle before the
						// selection starts, so it opens the record there.
						const isBlindTap = !selecting && (nativeEvent as PointerEvent).pointerType === 'touch'

						if (isBlindTap) onOpen(id)
						else onToggle(id)
					}}
					className={cn(
						FOCUS_RING,
						'absolute end-0 top-0 cursor-pointer rounded-full p-1.5 focus-visible:outline-offset-0',
						// A finger holds the cover, so its tap on the corner is for the cover.
						!selecting &&
							'pointer-coarse:pointer-events-none opacity-0 focus-visible:opacity-100 group-hover:opacity-100',
					)}
				>
					<PickMark picked={picked} className="size-6" />
				</button>
			)}
		</div>
	)
})

/** Props for {@link RecordWall}. */
export type RecordWallProps = {
	/** The records, in the order of the sort. */
	records: readonly VinylRecord[]
	/** Gives the subtitle of a record. A sort with no subtitles leaves it out. */
	section?: RecordSection
	/** The address that opens a record. */
	recordHref: (id: string) => string
	/** Fires with the id of the record that the reader opens. */
	onOpen: (id: string) => void
	/** The records that the user selects. A shared page has none. */
	selection?: RecordSelection
}

/**
 * The covers of the collection, each with its title and its artist. A press
 * opens the record, or selects it while the user selects. A mouse over a cover
 * shows the circle that selects it. A muted subtitle is above the first cover of
 * each section, and starts a new row.
 */
export function RecordWall({ records, section, recordHref, onOpen, selection }: RecordWallProps) {
	const selected = new Set(selection?.records.map(({ id }) => id))

	return (
		<Columns
			columns={{ initial: 2, sm: 3, lg: 4, xl: 6 }}
			gap="xl"
			className="px-6 pt-2 pb-6 min-[120rem]:grid-cols-8"
		>
			{records.map((record, index) => {
				const subtitle = section?.(record)

				const previous = records[index - 1]

				const startsSection = !previous || subtitle !== section?.(previous)

				return (
					<Fragment key={record.id}>
						{subtitle && startsSection && (
							<ColumnsItem span="full">
								<Text as="h2" tone="muted" className="font-medium">
									{subtitle}
								</Text>
							</ColumnsItem>
						)}

						<RecordCard
							record={record}
							index={index}
							href={recordHref(record.id)}
							picked={selected.has(record.id)}
							selecting={selection?.active ?? false}
							onOpen={onOpen}
							onToggle={selection?.toggle}
						/>
					</Fragment>
				)
			})}
		</Columns>
	)
}
