import { useInView } from 'motion/react'
import { Fragment, useRef } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { cn } from 'ui/core'
import { Rating } from 'ui/rating'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useCoversInView } from '../../hooks/use-covers-in-view'
import type { VinylRecord } from '../../types'
import type { CollectionSettings, CoverSize } from '../../utilities/collection-settings'
import { recordYear } from '../../utilities/record-sort'
import { useCollectionSettings } from '../collection-settings'
import { CoverArt } from '../cover-art'
import { PickMark } from '../pick-mark'
import type { RecordWallProps } from '../record-wall'
import { VinylDisc } from '../vinyl-disc'

type RecordListProps = Omit<RecordWallProps, 'recordHref'>

/** Observe groups of rows together. Keep the first screen ready for a tap on the status bar. */
const GROUP = 16

/** The box of the picture for each size, and the height of a row that holds it with room above and below. */
const SIZES: Readonly<Record<CoverSize, { picture: string; row: string }>> = {
	sm: { picture: 'size-10', row: 'min-h-14' },
	md: { picture: 'size-15', row: 'min-h-19' },
	lg: { picture: 'size-20', row: 'min-h-24' },
}

/** The height of a row: one line per field, and room above and below. A wide row has its color at its end. */
const ROW_HEIGHT = {
	plain: { unrated: 'h-16', rated: 'h-[5.1875rem]' },
	color: { unrated: 'h-21 md:h-16', rated: 'h-[6.4375rem] md:h-[5.1875rem]' },
} as const

/**
 * The records of the collection as rows, each with its picture, its title, its artist, and its
 * stars. A wide row has the color and the year at its end. On a narrow screen, only a copy that
 * the user also has in another color shows its color, under the artist. The page scrolls, so a phone can take it back to the top.
 */
export function RecordList(props: RecordListProps) {
	const { settings } = useCollectionSettings()

	const list = useRef<HTMLElement>(null)
	const isEager = useCoversInView(list, 'list')

	const selected = new Set(props.selection?.picked.map(({ id }) => id))

	return (
		<section ref={list} aria-label="Records" className="px-6">
			{Array.from({ length: Math.ceil(props.records.length / GROUP) }, (_, group) => {
				const start = group * GROUP
				return (
					<Rows
						// A record that comes or goes moves the others between the groups. With the id of a record
						// as the key, each later group would mount again and be empty until it is seen near the screen.
						key={start}
						{...props}
						isEager={isEager}
						settings={settings}
						start={start}
						selected={selected}
					/>
				)
			})}
		</section>
	)
}

/** A group of rows. It draws what they hold only near the screen. */
function Rows({
	records,
	colors,
	section,
	selection,
	onOpen,
	start,
	selected,
	isEager,
	settings,
}: RecordListProps & {
	isEager: ReturnType<typeof useCoversInView>
	settings: CollectionSettings
	start: number
	selected: ReadonlySet<string>
}) {
	const group = useRef<HTMLDivElement>(null)
	const near = useInView(group, { margin: '900px 0px', initial: isEager(start, start + GROUP - 1) })

	return (
		<div ref={group}>
			{records.slice(start, start + GROUP).map((record, offset) => {
				const index = start + offset
				const subtitle = section?.(record)
				const previous = records[index - 1]
				const startsSection = !previous || subtitle !== section?.(previous)

				return (
					<Fragment key={record.id}>
						{subtitle && startsSection && (
							<Text as="h2" tone="muted" className="py-2 font-medium">
								{subtitle}
							</Text>
						)}

						<Row
							record={record}
							distinctColor={colors.get(record.id)}
							index={index}
							draw={start === 0 || near}
							eager={isEager(index)}
							settings={settings}
							divided={!startsSection}
							picked={selected.has(record.id)}
							selecting={selection?.active ?? false}
							onOpen={onOpen}
							onToggle={selection?.toggle}
						/>
					</Fragment>
				)
			})}
		</div>
	)
}

/** Props for {@link Row}. */
type RowProps = {
	record: VinylRecord
	/** The color, where the title and the artist do not tell the record from another one. */
	distinctColor?: string
	/** The place of the record in the list, from 0. */
	index: number
	/** The row is near the screen, so it shows what it holds. */
	draw: boolean
	/** The cover loads before the others. */
	eager: boolean
	settings: CollectionSettings
	/** A line is above the row. The first row of a section has none. */
	divided: boolean
	picked: boolean
	/** The user selects, so a press selects the record, and does not open it. */
	selecting: boolean
	onOpen: RecordListProps['onOpen']
	/** Selects the record, or lets go of it. A shared page has none. */
	onToggle?: (id: string) => void
}

/**
 * One record of the list. Keep its button, its name and its height even far from the
 * screen. Focus, a jump from the wall and a fast scroll can all reach an unpainted record.
 */
function Row({
	record,
	distinctColor,
	index,
	draw,
	eager,
	settings: { picture, coverSize },
	divided,
	picked,
	selecting,
	onOpen,
	onToggle,
}: RowProps) {
	const { id, title, artist, rating, cover, format, color } = record

	const year = recordYear(record)

	const button = useRef<HTMLButtonElement>(null)

	const size = SIZES[coverSize]

	return (
		<button
			ref={button}
			type="button"
			data-row-index={index}
			aria-label={[title, artist, color, year, rating && `${rating} out of 5 stars`]
				.filter(Boolean)
				.join(', ')}
			{...(selecting && { role: 'checkbox', 'aria-checked': picked })}
			onClick={() => (selecting ? onToggle?.(id) : onOpen(id, button.current))}
			className={cn(
				FOCUS_RING,
				'flex w-full cursor-pointer scroll-mt-4 scroll-mb-14 items-center rounded-none border-zinc-950/5 text-start text-sm leading-5 dark:border-white/10',
				divided && 'border-t',
				ROW_HEIGHT[distinctColor ? 'color' : 'plain'][rating ? 'rated' : 'unrated'],
				size.row,
			)}
		>
			{draw && (
				<Flex as="span" gap="md" full>
					{picture === 'record' ? (
						<VinylDisc format={format} className={size.picture} />
					) : (
						<CoverArt eager={eager} src={cover?.thumbnail} className={size.picture} />
					)}

					{selecting && <PickMark picked={picked} />}

					<span className="min-w-0 grow">
						<span className="block truncate text-base font-medium">{title}</span>

						<Text as="span" tone="muted" className="block truncate">
							{artist}
						</Text>

						{distinctColor && (
							<Text as="span" tone="muted" className="block truncate md:hidden">
								{distinctColor}
							</Text>
						)}

						{!!rating && <Rating readOnly size="sm" value={rating} className="flex" />}
					</span>

					<Text as="span" tone="muted" className="w-64 shrink-0 truncate max-md:hidden lg:w-80">
						{color}
					</Text>

					<Text
						as="span"
						tone="muted"
						className="w-10 shrink-0 text-end tabular-nums max-md:hidden"
					>
						{year}
					</Text>
				</Flex>
			)}
		</button>
	)
}
