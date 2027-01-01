'use client'

import { Info, ListMusic } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useScrollRegion } from 'ui/hooks'
import { IconButton } from 'ui/icon-button'
import { Flex } from 'ui/structure/flex'

/** Props for {@link RecordView}. */
export type RecordViewProps = {
	title: string
	artist: ReactNode
	menu?: ReactNode
	tracks: ReactNode
	footer?: ReactNode
	/** The facts of the record or pressing. */
	children: ReactNode
}

const SCROLLER =
	'scroll-fade-block min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4 focus-visible:outline-offset-[-2px]'

/** The credit stays below the sleeve. Keep the list mounted so a look at the facts keeps the scroll. */
export function RecordView({ title, artist, menu, tracks, children, footer }: RecordViewProps) {
	const [details, setDetails] = useState(false)
	const list = useScrollRegion({ label: 'Tracklist' })
	const facts = useScrollRegion({ label: 'Record details' })
	return (
		<>
			<Flex
				align="center"
				gap="sm"
				className="max-h-[40%] items-center-safe shrink-0 overflow-y-auto py-4 [@media(max-height:500px)]:py-2"
			>
				<div className="min-w-0 grow wrap-anywhere">
					<h2 className="text-xl/6 font-semibold">{title}</h2>
					<div className="mt-1 text-zinc-500 dark:text-zinc-400">{artist}</div>
				</div>
				<IconButton
					variant="bare"
					aria-label={details ? 'Show tracks' : 'Record details'}
					icon={details ? ListMusic : Info}
					onClick={() => setDetails(!details)}
				/>
				{menu}
			</Flex>
			<div ref={list} hidden={details} className={SCROLLER}>
				<h3 className="sr-only">Tracks</h3>
				{tracks}
			</div>
			{details && (
				<div ref={facts} className={SCROLLER}>
					{children}
				</div>
			)}
			{footer && (
				<Flex
					direction="col"
					gap="sm"
					className="max-h-[45%] shrink-0 overflow-y-auto border-t border-white/15 py-3 [@media(max-height:500px)]:py-1"
				>
					{footer}
				</Flex>
			)}
		</>
	)
}
