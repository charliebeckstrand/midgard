'use client'

import { useComposedRefs } from 'motion/react'
import type { ReactNode, Ref } from 'react'
import { useState } from 'react'
import { useScrollRegion } from 'ui/hooks'
import { LightboxAside, LightboxEdge } from 'ui/lightbox'
import { Text } from 'ui/text'
import type { TracksRead } from '../../queries/tracks-queries'
import type { VinylFormat } from '../../types'
import { splitDiscs } from '../../utilities/record-sides'
import { ReadTracks } from './read-tracks'
import { RecordDiscs } from './record-discs'
import { SECTION, SectionHeading } from './section-heading'
import { useDiscInView } from './use-disc-in-view'

/** Props for {@link RecordView}. */
export type RecordViewProps = {
	title: string
	artist: ReactNode
	/** The choice of the pressing, as a row under the credit. */
	pressing?: ReactNode
	/** The read of the tracks, which also tells how many records the sleeve has. */
	read: TracksRead
	/** The size of the records. */
	format?: VinylFormat
	/** The picture on the labels. */
	label?: string
	footer?: ReactNode
	/** The facts of the record, which follow the tracks. */
	facts?: ReactNode
}

/**
 * The tracks beside the sleeve, or under it on a phone. They scroll when they do not fit, and
 * fade at an edge with more tracks past it. The fade is higher than a track, so it always shows.
 * The scrollbar is beside the list and has its height, so the space above and below is a margin.
 * The box around the list draws the focus ring, because the fade would also take the ring.
 */
function Tracklist({ children, ref }: { children: ReactNode; ref: Ref<HTMLDivElement> }) {
	const setList = useComposedRefs(ref, useScrollRegion({ label: 'Tracklist' }))

	return (
		<div className="-mx-4 my-4 flex min-h-0 flex-col rounded-lg has-[>:focus-visible]:outline-2 has-[>:focus-visible]:outline-offset-2 has-[>:focus-visible]:outline-focus-600 dark:has-[>:focus-visible]:outline-focus-500 has-[>:focus-visible]:focus-hue">
			<div
				ref={setList}
				// The label of the record turns with this scroll (`globals.css`).
				className="scroll-fade-block [--scroll-fade-size:--spacing(20)] relative min-h-0 overflow-y-auto overscroll-contain scroll-smooth px-4 outline-none [scroll-timeline:--tracklist] motion-reduce:scroll-auto"
			>
				{children}
			</div>
		</div>
	)
}

/**
 * The sleeve of an album, with its credit under it and its records out of its edge.
 *
 * The tracks of all records are there from the start, and the facts follow them. They are beside
 * the sleeve, or under the credit on a phone. The record whose tracks are in view is bright, and a
 * press on a record goes to its tracks.
 */
export function RecordView({
	title,
	artist,
	pressing,
	read,
	format,
	label,
	footer,
	facts,
}: RecordViewProps) {
	// One record is out while the tracks load. The others come out when they are there.
	const discs = splitDiscs(read.tracks ?? [])

	const [list, setList] = useState<HTMLDivElement | null>(null)

	const { inView, goTo } = useDiscInView(list, discs.length, read.tracks)

	return (
		<>
			{/* The order of Tab: a record, its tracks, and the credit. */}
			<LightboxEdge>
				<RecordDiscs
					count={discs.length}
					inView={inView}
					onPick={goTo}
					format={format}
					label={label}
				/>

				{/* The shadow of the sleeve, so a label in the color of the cover keeps its edge. */}
				<span className="pointer-events-none absolute inset-y-[4cqh] start-0 z-50 w-[6cqh] bg-linear-to-r from-black/60 to-transparent" />
			</LightboxEdge>

			<LightboxAside>
				<Tracklist ref={setList}>
					{discs.map(({ sides }, index) => (
						<div
							// The records have a fixed order.
							// biome-ignore lint/suspicious/noArrayIndexKey: the index is the identity of a record
							key={index}
							data-disc={index}
							className={SECTION}
						>
							<h3 className="sr-only">
								{discs.length > 1 ? `Record ${index + 1} of ${discs.length}` : 'Tracks'}
							</h3>

							<ReadTracks {...read} sides={sides} />
						</div>
					))}

					{/* The facts wait for the tracks, which would move them. */}
					{facts && (read.tracks || read.isError) && (
						<div className={SECTION}>
							<SectionHeading as="h3">Details</SectionHeading>

							{/* The space above the first track of a side, which the first fact does not have. */}
							<div className="pt-2.5">{facts}</div>
						</div>
					)}
				</Tracklist>
			</LightboxAside>

			<div className="shrink-0 pt-4 wrap-anywhere">
				<h2 className="text-xl/6 font-semibold">{title}</h2>
				<Text as="div" tone="muted" className="mt-1">
					{artist}
				</Text>
			</div>

			{pressing && <div className="shrink-0 pt-3.5">{pressing}</div>}

			{footer && <div className="shrink-0 pt-3.5">{footer}</div>}
		</>
	)
}
