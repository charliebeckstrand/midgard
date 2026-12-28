import { FOCUS_RING } from 'shared/focus-ring'
import { inPlaceClick } from 'shared/in-place-click'
import { cn } from 'ui/core'
import { Link } from 'ui/link'
import { Columns } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { RecordSelection } from '../../hooks/use-record-selection'
import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'
import { PickMark } from '../pick-mark'

/**
 * How many covers load before the others: those that a phone shows first, and the
 * first row of the widest screen. More would hold back the code of the page.
 */
const FIRST_COVERS = 6

/** Props for {@link RecordWall}. */
export type RecordWallProps = {
	records: readonly VinylRecord[]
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
 * shows the circle that selects it.
 */
export function RecordWall({ records, recordHref, onOpen, selection }: RecordWallProps) {
	const selected = new Set(selection?.records.map(({ id }) => id))

	return (
		<Columns
			columns={{ initial: 2, sm: 3, lg: 4, xl: 6 }}
			gap="xl"
			className="px-6 pt-2 pb-6 min-[120rem]:grid-cols-8"
		>
			{records.map((record, index) => {
				const { id, title, artist, cover } = record

				const picked = selected.has(id)

				return (
					<div
						key={id}
						data-row-index={index}
						// The page keeps the focus clear of the header. The margin of the link and of the
						// circle keeps it clear of the bar under the header.
						className="group relative min-w-0 *:scroll-mt-24"
					>
						<Link
							href={recordHref(id)}
							onClick={inPlaceClick(() => (selection?.active ? selection.toggle(id) : onOpen(id)))}
							// A long press selects the record, so it must not lift the link.
							draggable={false}
							className="block"
						>
							<Stack gap="sm">
								<CoverArt
									src={cover && coverUrl(cover, 500)}
									eager={index < FIRST_COVERS}
									className={cn(
										'aspect-square w-full',
										picked && 'outline-2 outline-offset-2 outline-blue-600 dark:outline-blue-500',
									)}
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

						{selection && (
							<button
								type="button"
								aria-pressed={picked}
								aria-label={`Select ${title}`}
								onClick={({ nativeEvent }) => {
									// On a laptop with a touch screen, a finger does not see the circle before the
									// selection starts, so it opens the record there.
									const isBlindTap =
										!selection.active && (nativeEvent as PointerEvent).pointerType === 'touch'

									if (isBlindTap) onOpen(id)
									else selection.toggle(id)
								}}
								className={cn(
									FOCUS_RING,
									'absolute end-0 top-0 cursor-pointer rounded-full p-1.5 focus-visible:outline-offset-0',
									// A finger holds the cover, so its tap on the corner is for the cover.
									!selection.active &&
										'pointer-coarse:pointer-events-none opacity-0 focus-visible:opacity-100 group-hover:opacity-100',
								)}
							>
								<PickMark picked={picked} className="size-6" />
							</button>
						)}
					</div>
				)
			})}
		</Columns>
	)
}
