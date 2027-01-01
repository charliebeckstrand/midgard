'use client'

import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import { useScrollRegion } from 'ui/hooks'
import { IconButton } from 'ui/icon-button'
import { LightboxActions, LightboxAside, LightboxEdge } from 'ui/lightbox'
import { Text } from 'ui/text'
import type { TracksRead } from '../../queries/tracks-queries'
import type { VinylFormat } from '../../types'
import { splitDiscs } from '../../utilities/record-sides'
import { DetailsDialog } from './details-dialog'
import { ReadTracks } from './read-tracks'
import { RecordDiscs } from './record-discs'

/** Props for {@link RecordView}. */
export type RecordViewProps = {
	title: string
	artist: ReactNode
	menu?: ReactNode
	/** The choice of the pressing, as a row under the credit. */
	pressing?: ReactNode
	/** The read of the tracks, which also tells how many records the sleeve has. */
	read: TracksRead
	/** The size of the records. */
	format?: VinylFormat
	/** The picture on the labels. */
	label?: string
	footer?: ReactNode
	/** The facts of the record or pressing. */
	children: ReactNode
}

/**
 * The tracks beside the sleeve, or under it on a phone. They scroll when they do not fit, and
 * fade at an edge with more tracks past it. The fade is higher than a track, so it always shows.
 * The scrollbar is beside the list and has its height, so the space above and below is a margin.
 */
function Tracklist({ children }: { children: ReactNode }) {
	const ref = useScrollRegion({ label: 'Tracklist' })

	return (
		<div
			ref={ref}
			className="scroll-fade-block [--scroll-fade-size:--spacing(20)] min-h-0 overflow-y-auto overscroll-contain -mx-4 my-4 px-4 focus-visible:outline-offset-[-2px]"
		>
			{children}
		</div>
	)
}

/**
 * The sleeve of an album, with its credit under it and its records out of its edge. A press
 * on a record shows its tracks, and the album moves to make room for them. A second press
 * puts the record back. The details open in a dialog over them.
 */
export function RecordView({
	title,
	artist,
	menu,
	pressing,
	read,
	format,
	label,
	footer,
	children,
}: RecordViewProps) {
	/** The index of the record whose tracks show. */
	const [picked, setPicked] = useState<number | null>(null)

	const [detailed, setDetailed] = useState(false)

	// One record is out while the tracks load. The others come out when they are there.
	const discs = splitDiscs(read.tracks ?? [])

	// Another pressing can have fewer records.
	const at = picked === null ? undefined : Math.min(picked, discs.length - 1)

	// The record that shows its tracks, which takes the focus back from them on Escape.
	const discRef = useRef<HTMLElement>(null)

	const pick = (index: number, disc: HTMLElement) => {
		discRef.current = disc

		setPicked(index === at ? null : index)
	}

	const handleClose = () => {
		discRef.current?.focus()

		setPicked(null)
	}

	return (
		<>
			<LightboxEdge>
				<RecordDiscs count={discs.length} picked={at} onPick={pick} format={format} label={label} />

				{/* The shadow of the sleeve, so a label in the color of the cover keeps its edge. */}
				<span className="pointer-events-none absolute inset-y-[4cqh] start-0 z-50 w-[6cqh] bg-linear-to-r from-black/60 to-transparent" />
			</LightboxEdge>

			<div className="shrink-0 pt-4 wrap-anywhere">
				<h2 className="text-xl/6 font-semibold">{title}</h2>
				<Text as="div" tone="muted" className="mt-1">
					{artist}
				</Text>
			</div>

			<LightboxActions>
				<IconButton
					variant="flush"
					aria-label="Record details"
					aria-haspopup="dialog"
					icon={Info}
					onClick={() => setDetailed(true)}
				/>

				{menu}
			</LightboxActions>

			{pressing && <div className="shrink-0 pt-3.5">{pressing}</div>}

			{footer && <div className="shrink-0 pt-3.5">{footer}</div>}

			{at !== undefined && (
				<LightboxAside onClose={handleClose}>
					{/* Each record starts at its first track. */}
					<Tracklist key={at}>
						<h3 className="sr-only">
							{discs.length > 1 ? `Record ${at + 1} of ${discs.length}` : 'Tracks'}
						</h3>

						<ReadTracks {...read} sides={discs[at]?.sides ?? []} />
					</Tracklist>
				</LightboxAside>
			)}

			<DetailsDialog open={detailed} onOpenChange={setDetailed}>
				{children}
			</DetailsDialog>
		</>
	)
}
