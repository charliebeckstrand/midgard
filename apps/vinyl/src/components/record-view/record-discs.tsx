'use client'

import type { CSSProperties } from 'react'
import { useState } from 'react'
import { cn } from 'ui/core'
import type { VinylFormat } from '../../types'
import { VinylDisc } from '../vinyl-disc'

/** The focus ring, on a box over the picture of the disc, which would cover the ring of the button. */
const RING =
	'outline-none after:absolute after:inset-0 after:rounded-full focus-visible:after:outline-2 after:-outline-offset-2 after:outline-focus-600 dark:after:outline-focus-500 focus-visible:focus-hue'

/** Props for {@link RecordDiscs}. */
type RecordDiscsProps = {
	count: number
	/** The index of the record whose tracks are in view. */
	inView: number
	/** Goes to the tracks of a record. */
	onPick: (index: number) => void
	format?: VinylFormat
	/** The picture on the labels. */
	label?: string
}

/** The dim of each record but the one whose tracks are in view. */
const DIM = 'brightness-50 hover:brightness-75 focus-visible:brightness-75'

/**
 * The records of an album, which come out of its sleeve when the viewer opens. Each one is a
 * button that goes to its tracks. The first record is on top, and the same part of each one shows.
 */
export function RecordDiscs({ count, inView, onPick, format, label }: RecordDiscsProps) {
	// The records that come with the tracks slide out on their own. The sleeve lets out the others.
	const [first] = useState(count)

	return Array.from({ length: count }, (_, index) => (
		<button
			// The records have a fixed order.
			// biome-ignore lint/suspicious/noArrayIndexKey: the index is the identity of a record
			key={index}
			type="button"
			aria-label={count > 1 ? `Tracks of record ${index + 1}` : 'Tracks'}
			onClick={() => onPick(index)}
			style={{ '--part': (index + 1) / count, zIndex: count - index } as CSSProperties}
			className={cn(
				'pointer-events-auto absolute start-0 top-[2.5cqh] size-[95cqh] cursor-pointer rounded-full',
				// Half of the last record shows. The sleeve hides the part that is not out.
				'translate-x-[calc(var(--part)*50%-100%)] transition-[translate,filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
				index >= first && 'starting:-translate-x-full',
				RING,
				index !== inView && DIM,
			)}
		>
			<VinylDisc sleeved format={format} label={label} className="size-full" />
		</button>
	))
}
