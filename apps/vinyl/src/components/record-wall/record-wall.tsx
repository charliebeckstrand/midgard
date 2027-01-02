'use client'

import type { KeyboardEvent } from 'react'
import { Fragment, memo, useRef } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import { cn } from 'ui/core'
import { Link } from 'ui/link'
import type { ColumnsProps } from 'ui/structure/columns'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCoversInView } from '../../hooks/use-covers-in-view'
import type { RecordSelection } from '../../hooks/use-record-selection'
import type { VinylRecord } from '../../types'
import type { CoverSize, RecordPicture } from '../../utilities/collection-settings'
import type { RecordSection } from '../../utilities/record-sections'
import { useCollectionSettings } from '../collection-settings'
import { CoverArt } from '../cover-art'
import { PICKED_RING, PickMark } from '../pick-mark'
import { VinylDisc } from '../vinyl-disc'

/** Props for {@link RecordCard}. */
type RecordCardProps = {
	record: VinylRecord
	/** The color of the vinyl, where the title and the artist do not tell the record from another one. */
	color?: string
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
	color,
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

	/** Selects with Space, which scrolls the page from a link. Enter clicks the link. */
	const pressSpace = (event: KeyboardEvent) => {
		if (event.key !== ' ') return

		event.preventDefault()

		if (!event.repeat) onToggle?.(id)
	}

	return (
		<div
			data-row-index={index}
			// The page keeps the focus clear of the header. The margins of the link keep it clear of
			// the header, and of the foot of the page. The margin of the card does the same for the header when the page scrolls to the card.
			className="min-w-0 scroll-mt-4 *:scroll-mt-4 *:scroll-mb-14"
		>
			<Link
				ref={link}
				href={href}
				onClick={inPlaceClick(() => (selecting ? onToggle?.(id) : onOpen(id, link.current)))}
				// A long press selects the record, so it must not lift the link.
				draggable={false}
				{...(selecting && { role: 'checkbox', 'aria-checked': picked, onKeyDown: pressSpace })}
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

					<Flex gap="sm" align="center">
						{selecting && <PickMark picked={picked} />}

						<div className="min-w-0">
							<Text as="div" className="truncate font-medium">
								{title}
							</Text>

							<Text as="div" tone="muted" className="truncate">
								{artist}
							</Text>

							{color && (
								<Text as="div" tone="muted" className="truncate">
									{color}
								</Text>
							)}
						</div>
					</Flex>
				</Stack>
			</Link>
		</div>
	)
})

/** The records in a row of the wall for each size of the pictures: a smaller picture puts more in a row. */
const TRACKS: Readonly<Record<CoverSize, Pick<ColumnsProps, 'columns' | 'className'>>> = {
	sm: {
		columns: { initial: 3, sm: 4, lg: 6 },
		className: 'xl:grid-cols-8 min-[120rem]:grid-cols-10',
	},
	md: { columns: { initial: 2, sm: 3, lg: 4, xl: 6 }, className: 'min-[120rem]:grid-cols-8' },
	lg: { columns: { initial: 1, sm: 2, lg: 3, xl: 4 }, className: 'min-[120rem]:grid-cols-6' },
}

/** Props for {@link RecordWall}. */
export type RecordWallProps = {
	/** The records, in the order of the sort. */
	records: readonly VinylRecord[]
	/** The colors that tell two copies of an album apart, by the id of the record (see `distinctColors`). */
	colors: ReadonlyMap<string, string>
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
 * The records of the collection, each as its cover or as its disc, with its title and its artist.
 * A copy that the user also has in another color shows its own color. A press opens the record. While the user selects, each title has a circle, and a press
 * selects the record. A muted subtitle is above the first record of
 * each section, and starts a new row.
 */
export function RecordWall({
	records,
	colors,
	section,
	recordHref,
	onOpen,
	selection,
}: RecordWallProps) {
	const { picture, coverSize } = useCollectionSettings().settings

	const { columns, className } = TRACKS[coverSize]

	const wall = useRef<HTMLDivElement>(null)

	const isEager = useCoversInView(wall)

	const selected = new Set(selection?.records.map(({ id }) => id))

	return (
		// No space of its own at the top or the bottom, because the header and the foot have theirs.
		<Columns ref={wall} columns={columns} gap="xl" className={cn('px-6', className)}>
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
							color={colors.get(record.id)}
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
