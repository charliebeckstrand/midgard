'use client'

import { Fragment, memo, useRef } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { inPlaceClick } from 'shared/in-place-click'
import { cn } from 'ui/core'
import { Link } from 'ui/link'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCoversInView } from '../../hooks/use-covers-in-view'
import type { RecordSelection } from '../../hooks/use-record-selection'
import type { VinylRecord } from '../../types'
import type { RecordPicture } from '../../utilities/collection-settings'
import type { RecordSection } from '../../utilities/record-sections'
import { useCollectionSettings } from '../collection-settings'
import { CoverArt } from '../cover-art'
import { PICKED_RING, PickMark } from '../pick-mark'
import { VinylDisc } from '../vinyl-disc'

/** Props for {@link RecordCard}. */
type RecordCardProps = {
	record: VinylRecord
	/** The place of the record on the wall, from 0. */
	index: number
	/** The cover loads before the others. */
	eager: boolean
	/** What the wall shows of the record. */
	picture: RecordPicture
	/** The address that opens the record. */
	href: string
	picked: boolean
	/** The user selects, so a press selects the record, and does not open it. */
	selecting: boolean
	onOpen: (id: string, trigger: HTMLElement | null) => void
	/** Selects the record, or lets go of it. A shared page has none. */
	onToggle?: (id: string) => void
}

/**
 * One record of the wall. While the user selects, the memo limits the render
 * of a press to its own record, because a large collection has many.
 */
const RecordCard = memo(function RecordCard({
	record,
	index,
	eager,
	picture,
	href,
	picked,
	selecting,
	onOpen,
	onToggle,
}: RecordCardProps) {
	const { id, title, artist, cover, format } = record
	const link = useRef<HTMLAnchorElement>(null)

	return (
		<div
			data-row-index={index}
			// The page keeps the focus clear of the header. The margins of the link and of the
			// circle keep it clear of the header, and of the foot of the page. The
			// margin of the card does the same for the header when the page scrolls to the card.
			className="group relative min-w-0 scroll-mt-4 *:scroll-mt-4 *:scroll-mb-14"
		>
			<Link
				ref={link}
				href={href}
				onClick={inPlaceClick(() => (selecting ? onToggle?.(id) : onOpen(id, link.current)))}
				// A long press selects the record, so it must not lift the link.
				draggable={false}
				className="block"
			>
				<Stack gap="sm">
					{picture === 'record' ? (
						<VinylDisc format={format} picked={picked} className="aspect-square w-full" />
					) : (
						<CoverArt
							src={cover?.url}
							eager={eager}
							className={cn('aspect-square w-full', picked && PICKED_RING)}
						/>
					)}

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

						if (isBlindTap) onOpen(id, link.current)
						else onToggle(id)
					}}
					className={cn(
						FOCUS_RING,
						'absolute end-0 top-0 cursor-pointer rounded-full p-1.5 focus-visible:outline-offset-0',
						// A finger holds the picture, so its tap on the corner is for the picture.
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
	onOpen: (id: string, trigger: HTMLElement | null) => void
	/** The records that the user selects. A shared page has none. */
	selection?: RecordSelection
}

/**
 * The records of the collection, each as its cover or as its disc, with its title and its artist. A press
 * opens the record, or selects it while the user selects. A mouse over a record
 * shows the circle that selects it. A muted subtitle is above the first record of
 * each section, and starts a new row.
 */
export function RecordWall({ records, section, recordHref, onOpen, selection }: RecordWallProps) {
	const { picture } = useCollectionSettings().settings

	const wall = useRef<HTMLDivElement>(null)

	const isEager = useCoversInView(wall)

	const selected = new Set(selection?.records.map(({ id }) => id))

	return (
		// No space of its own at the top, so the header has the same space below its content as above it.
		<Columns
			ref={wall}
			columns={{ initial: 2, sm: 3, lg: 4, xl: 6 }}
			gap="xl"
			className="px-6 pb-6 min-[120rem]:grid-cols-8"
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
							eager={isEager(index)}
							picture={picture}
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
