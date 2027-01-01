'use client'

import type { CSSProperties } from 'react'
import { useState } from 'react'
import { cn } from 'ui/core'
import type { VinylFormat } from '../../types'
import { VinylDisc } from '../vinyl-disc'

/** How much of the first record shows, as a part of what shows of the last one, by the number of records. */
const FIRST = [1, 0.55, 0.4]

/** How much of each record shows past the edge of the sleeve, as a part of what shows of the last one. */
function fanOut(count: number): number[] {
	const first = FIRST[count - 1] ?? 0.2

	const step = count > 1 ? (1 - first) / (count - 1) : 0

	return Array.from({ length: count }, (_, index) => first + index * step)
}

/** How much of the last record shows, in percent of the record: in its sleeve, and beside the facts or the tracks. */
const REACH = { rest: 25, facts: 37.5, tracks: 45 }

/** Props for {@link RecordDiscs}. */
type RecordDiscsProps = {
	count: number
	/** Whether the album made room for the tracks or the facts. The records then come out further. */
	open: boolean
	/** The index of the record whose tracks show. */
	picked?: number
	onPick: (index: number, disc: HTMLElement) => void
	format?: VinylFormat
	/** The picture on the labels. */
	label?: string
}

/**
 * The records of an album, which come out of its sleeve when the viewer opens. Each one is a
 * button that shows its tracks. The first record is on top, so a part of each one shows.
 */
export function RecordDiscs({ count, open, picked, onPick, format, label }: RecordDiscsProps) {
	// The records that come with the tracks slide out on their own. The sleeve lets out the others.
	const [first] = useState(count)

	const aside = picked === undefined ? REACH.facts : REACH.tracks

	const reach = open ? aside : REACH.rest

	return fanOut(count).map((part, index) => {
		const isPicked = index === picked

		return (
			<button
				// The records have a fixed order.
				// biome-ignore lint/suspicious/noArrayIndexKey: the index is the identity of a record
				key={index}
				type="button"
				aria-label={count > 1 ? `Tracks of record ${index + 1}` : 'Tracks'}
				aria-expanded={isPicked}
				onClick={(event) => onPick(index, event.currentTarget)}
				style={{ '--out': `${part * reach}%`, zIndex: count - index } as CSSProperties}
				className={cn(
					'group/disc pointer-events-auto absolute start-0 top-[2.5cqh] size-[95cqh] cursor-pointer rounded-full',
					// The sleeve hides the part that is not out.
					'translate-x-[calc(var(--out)-100%)] transition-[translate,filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
					index >= first && 'starting:-translate-x-full',
					'outline-offset-[-3px] focus-visible:outline-3 focus-visible:outline-blue-500',
					isPicked && 'translate-x-[calc(var(--out)-95%)]',
					// A record in its sleeve comes out to meet the pointer, and it takes those behind it along, so
					// it does not cover them. Beside the tracks, all of them are
					// out already, so there it moves less than the one that the reader picked.
					!open && [
						'hover:translate-x-[calc(var(--out)-87.5%)] focus-visible:translate-x-[calc(var(--out)-87.5%)]',
						'[@media(hover:hover)]:[:hover~&]:translate-x-[calc(var(--out)-87.5%)] [:focus-visible~&]:translate-x-[calc(var(--out)-87.5%)]',
					],
					open &&
						!isPicked &&
						'hover:translate-x-[calc(var(--out)-97.5%)] focus-visible:translate-x-[calc(var(--out)-97.5%)]',
					picked !== undefined &&
						!isPicked &&
						'brightness-50 hover:brightness-75 focus-visible:brightness-75',
				)}
			>
				<VinylDisc sleeved format={format} label={label} turned={isPicked} className="size-full" />
			</button>
		)
	})
}
