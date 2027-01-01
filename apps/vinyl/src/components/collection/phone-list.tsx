import { useInView } from 'motion/react'
import { Fragment, useRef } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { cn } from 'ui/core'
import { Rating } from 'ui/rating'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useCoversInView } from '../../hooks/use-covers-in-view'
import type { CollectionSettings, ColumnId } from '../../utilities/collection-settings'
import { useCollectionSettings } from '../collection-settings'
import { PhonePicture } from '../phone-picture'
import { PickMark } from '../pick-mark'
import type { RecordWallProps } from '../record-wall'

type PhoneListProps = Omit<RecordWallProps, 'recordHref'>

/** Observe groups of rows together. Keep the first screen ready for a tap on the status bar. */
const GROUP = 16

/** The phone scrolls the page, so the system can take it back to the top. */
export function PhoneList(props: PhoneListProps) {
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

/**
 * Keep the button, its name and its height even far from the screen. Focus,
 * a jump from the wall and a fast scroll can all reach an unpainted record.
 */
function Rows({
	records,
	section,
	selection,
	onOpen,
	start,
	selected,
	isEager,
	settings,
}: PhoneListProps & {
	isEager: ReturnType<typeof useCoversInView>
	settings: CollectionSettings
	start: number
	selected: ReadonlySet<string>
}) {
	const group = useRef<HTMLDivElement>(null)
	const near = useInView(group, { margin: '900px 0px', initial: isEager(start, start + GROUP - 1) })
	const draw = start === 0 || near
	const { hidden, pins, picture, coverSize } = settings
	const shows = (id: ColumnId) => !hidden.includes(id) || (pins[id] ?? 'none') !== 'none'

	const covers = shows('Cover')
	const artists = shows('artist')
	const ratings = shows('rating')

	const rowClass = (rated: boolean, startsSection: boolean) =>
		cn(
			FOCUS_RING,
			'flex w-full scroll-mt-24 scroll-mb-14 cursor-pointer items-center rounded-none border-zinc-950/5 text-start text-sm leading-5 dark:border-white/10',
			!startsSection && 'border-t',
			// One line per field and room above and below the picture.
			artists && rated ? 'h-[5.1875rem]' : artists || rated ? 'h-16' : 'h-11',
			covers && { sm: 'min-h-14', md: 'min-h-19', lg: 'min-h-24' }[coverSize],
		)

	return (
		<div ref={group}>
			{records.slice(start, start + GROUP).map((record, offset) => {
				const index = start + offset
				const { id, title, artist, rating } = record
				const picked = selection?.active ? selected.has(id) : undefined
				const subtitle = section?.(record)
				const previous = records[index - 1]
				const startsSection = !previous || subtitle !== section?.(previous)
				const rated = ratings && !!rating

				return (
					<Fragment key={id}>
						{subtitle && startsSection && (
							<Text as="h2" tone="muted" className="py-2 font-medium">
								{subtitle}
							</Text>
						)}
						<button
							type="button"
							data-row-index={index}
							aria-label={[title, artists && artist, rated && `${rating} out of 5 stars`]
								.filter(Boolean)
								.join(', ')}
							aria-pressed={picked}
							onClick={(event) =>
								selection?.active ? selection.toggle(id) : onOpen(id, event.currentTarget)
							}
							className={rowClass(rated, startsSection)}
						>
							{draw && (
								<Flex as="span" gap="md" full>
									{covers ? (
										<span
											className={cn(
												'shrink-0',
												{ sm: 'size-10', md: 'size-15', lg: 'size-20' }[coverSize],
											)}
										>
											<PhonePicture
												eager={isEager(index)}
												record={record}
												picture={picture}
												picked={picked}
											/>
										</span>
									) : (
										picked !== undefined && <PickMark picked={picked} className="size-5 shrink-0" />
									)}
									<span className="min-w-0">
										<span className="block truncate text-base font-medium">{title}</span>
										{artists && (
											<Text as="span" tone="muted" className="block truncate">
												{artist}
											</Text>
										)}
										{rated && <Rating readOnly size="sm" value={rating} className="flex" />}
									</span>
								</Flex>
							)}
						</button>
					</Fragment>
				)
			})}
		</div>
	)
}
