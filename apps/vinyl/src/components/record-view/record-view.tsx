'use client'

import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import { useScrollRegion } from 'ui/hooks'
import { IconButton } from 'ui/icon-button'
import { LightboxAside, LightboxEdge } from 'ui/lightbox'
import { Flex } from 'ui/structure/flex'
import type { TracksRead } from '../../queries/tracks-queries'
import type { VinylFormat } from '../../types'
import { splitDiscs } from '../../utilities/record-sides'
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

/** What the aside shows: the tracks of the record with this index, or the facts. */
type Shown = number | 'facts'

/** The part beside the sleeve that scrolls, or under it on a phone. */
function Scroller({ label, children }: { label: string; children: ReactNode }) {
	const ref = useScrollRegion({ label })

	return (
		<div
			ref={ref}
			className="scroll-fade-block min-h-0 overflow-y-auto overscroll-contain -ms-4 ps-4 pt-4 pb-4 focus-visible:outline-offset-[-2px]"
		>
			{children}
		</div>
	)
}

/**
 * The sleeve of an album, with its credit under it and its records out of its edge. A press
 * on a record shows its tracks, and the album moves to make room for them. A second press
 * puts the record back. The facts take the place of the tracks, and the record goes part of
 * the way back.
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
	const [shown, setShown] = useState<Shown | null>(null)

	// One record is out while the tracks load. The others come out when they are there.
	const discs = splitDiscs(read.tracks ?? [])

	// Another pressing can have fewer records.
	const at = typeof shown === 'number' ? Math.min(shown, discs.length - 1) : undefined

	// The control that opened the aside, which takes the focus back from it on Escape.
	const openerRef = useRef<HTMLElement>(null)

	const toggle = (next: Shown, opener: HTMLElement) => {
		openerRef.current = opener

		setShown(next === (at ?? shown) ? null : next)
	}

	const handleClose = () => {
		openerRef.current?.focus()

		setShown(null)
	}

	return (
		<>
			<LightboxEdge>
				<RecordDiscs
					count={discs.length}
					open={shown !== null}
					picked={at}
					onPick={toggle}
					format={format}
					label={label}
				/>

				{/* The shadow of the sleeve, so a label in the color of the cover keeps its edge. */}
				<span className="pointer-events-none absolute inset-y-[4cqh] start-0 z-50 w-[6cqh] bg-linear-to-r from-black/60 to-transparent" />
			</LightboxEdge>

			<Flex align="center" gap="sm" className="shrink-0 pt-4">
				<div className="min-w-0 grow wrap-anywhere">
					<h2 className="text-xl/6 font-semibold">{title}</h2>
					<div className="mt-1 text-zinc-500 dark:text-zinc-400">{artist}</div>
				</div>

				<IconButton
					variant="bare"
					aria-label="Record details"
					aria-expanded={shown === 'facts'}
					icon={Info}
					onClick={(event) => toggle('facts', event.currentTarget)}
				/>

				{menu}
			</Flex>

			{pressing && <div className="shrink-0 pt-3.5">{pressing}</div>}

			{footer && <div className="shrink-0 pt-3.5">{footer}</div>}

			{shown !== null && (
				<LightboxAside onClose={handleClose}>
					{at === undefined ? (
						<Scroller label="Record details">{children}</Scroller>
					) : (
						// Each record starts at its first track.
						<Scroller key={at} label="Tracklist">
							<h3 className="sr-only">
								{discs.length > 1 ? `Record ${at + 1} of ${discs.length}` : 'Tracks'}
							</h3>

							<ReadTracks {...read} sides={discs[at]?.sides ?? []} />
						</Scroller>
					)}
				</LightboxAside>
			)}
		</>
	)
}
