'use client'

import type { CSSProperties } from 'react'
import { useState } from 'react'
import { cn } from 'ui/core'
import type { VinylFormat } from '../../types'
import { VinylDisc } from '../vinyl-disc'

/**
 * How much of the last record shows past the edge of the sleeve: with its tracks, which a phone
 * always has, and with none beside the sleeve, of one alone and of several.
 */
const REACH = {
	tracks: '[--reach:50%]',
	// One record comes out to meet the pointer.
	alone: 'lightbox-beside:[--reach:25%] lightbox-beside:hover:[--reach:37.5%]',
	// Several are out already and stay there, so the one that the reader goes to does not move away.
	several: 'lightbox-beside:[--reach:37.5%]',
}

/**
 * The record that has the keyboard focus comes out this far, or to the margin of the page. It
 * goes back in as its tracks come, in the time of the album that makes room for them.
 */
const PULLED = 'lightbox-beside:focus-visible:[--out:min(75%,var(--edge-room))]'

/** The focus ring, on a box over the picture of the disc, which would cover the ring of the button. */
const RING =
	'outline-none after:absolute after:inset-0 after:rounded-full focus-visible:after:outline-2 after:-outline-offset-2 after:outline-focus-600 dark:after:outline-focus-500 focus-visible:focus-hue'

/** Props for {@link RecordDiscs}. */
type RecordDiscsProps = {
	count: number
	/** The index of the record whose tracks show beside the sleeve. The album then made room, so the records come out further. */
	picked?: number
	/** The index of the record whose tracks are in view on a phone, which has the tracks of each one. */
	inView: number
	/** Whether the tracks are beside the sleeve, where a press shows and hides them. On a phone, it goes to them. */
	beside: boolean
	onPick: (index: number, disc: HTMLElement) => void
	format?: VinylFormat
	/** The picture on the labels. */
	label?: string
}

/** The light on a record. Each screen dims the records that the reader is not at. */
function discLight(lit: boolean, isPicked: boolean | undefined) {
	return [
		!lit && 'brightness-50',
		// With no tracks, the bright record is the one under the pointer.
		isPicked === undefined &&
			'lightbox-beside:brightness-100 lightbox-beside:group-hover/discs:not-hover:brightness-50',
		isPicked === true && 'lightbox-beside:brightness-100',
		isPicked === false &&
			'lightbox-beside:brightness-50 lightbox-beside:hover:brightness-75 lightbox-beside:focus-visible:brightness-75',
	]
}

/**
 * The records of an album, which come out of its sleeve when the viewer opens. Each one is a
 * button that shows or goes to its tracks. The first record is on top, and the same part of each
 * one shows.
 */
export function RecordDiscs({
	count,
	picked,
	inView,
	beside,
	onPick,
	format,
	label,
}: RecordDiscsProps) {
	// The records that come with the tracks slide out on their own. The sleeve lets out the others.
	const [first] = useState(count)

	const inSleeve = count > 1 ? REACH.several : REACH.alone

	return (
		<div className="group/discs">
			{Array.from({ length: count }, (_, index) => {
				const isPicked = picked === undefined ? undefined : index === picked

				return (
					<button
						// The records have a fixed order.
						// biome-ignore lint/suspicious/noArrayIndexKey: the index is the identity of a record
						key={index}
						type="button"
						aria-label={count > 1 ? `Tracks of record ${index + 1}` : 'Tracks'}
						aria-expanded={beside ? isPicked === true : undefined}
						onClick={(event) => onPick(index, event.currentTarget)}
						style={{ '--part': (index + 1) / count, zIndex: count - index } as CSSProperties}
						className={cn(
							'pointer-events-auto absolute start-0 top-[2.5cqh] size-[95cqh] cursor-pointer rounded-full',
							// The sleeve hides the part that is not out.
							'[--out:calc(var(--part)*var(--reach))] translate-x-[calc(var(--out)-100%)] transition-[translate,filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
							REACH.tracks,
							picked === undefined && [inSleeve, PULLED],
							index >= first && 'starting:-translate-x-full',
							RING,
							discLight(index === inView, isPicked),
						)}
					>
						<VinylDisc sleeved turns format={format} label={label} className="size-full" />
					</button>
				)
			})}
		</div>
	)
}
