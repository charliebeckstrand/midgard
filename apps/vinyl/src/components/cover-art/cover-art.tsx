'use client'

import { Disc3 } from 'lucide-react'
import Image from 'next/image'
import { useState } from 'react'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
import { COVER_EDGE } from './cover-edge'

/** A clear picture, for the list that does not show. */
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='

/** Props for {@link CoverArt}. */
export type CoverArtProps = {
	/** The address of the picture. A record with no cover has none. */
	src?: string
	/** The size of the sleeve, such as `size-10`. */
	className?: string
	/** The cover is on screen when the page opens, so its picture loads before the others. */
	eager?: boolean
	/** The list that uses this picture. The server sends both lists. */
	only?: 'phone' | 'grid'
}

/**
 * The cover of a record beside its title, so it has no text of its own. A
 * record whose picture does not load shows an empty sleeve.
 */
export function CoverArt({ src, className, eager = false, only }: CoverArtProps) {
	const [failed, setFailed] = useState<string>()

	const image = src !== undefined && failed !== src && (
		// Discogs already serves the cover at the size that the caller chose.
		<Image
			key={src}
			data-cover=""
			src={only === 'grid' ? PIXEL : src}
			alt=""
			fill
			unoptimized
			decoding={eager ? 'sync' : 'async'}
			loading={eager ? 'eager' : 'lazy'}
			fetchPriority={eager ? 'high' : undefined}
			// A picture drags alone, also in a link that does not. On a long press, iOS then lifts it
			// over the mark of the cover.
			draggable={false}
			className="rounded-[inherit] object-cover"
			// With onError, Next writes src again on mount to repeat a missed error.
			// Check the result of the first request and catch later errors in capture.
			ref={(node) => {
				if (node?.complete && node.naturalWidth === 0) setFailed(src)
			}}
			onErrorCapture={() => setFailed(src)}
		/>
	)

	// A picture has no automatic preload. Give its preload the same breakpoint as the list.
	const picture =
		image && only ? (
			<>
				{eager && only === 'phone' && (
					<link rel="preload" as="image" href={src} media="(width < 40rem)" fetchPriority="high" />
				)}
				<picture className="relative block size-full rounded-[inherit]">
					<source media="(width >= 40rem)" srcSet={only === 'grid' ? src : PIXEL} />
					{image}
				</picture>
			</>
		) : (
			image
		)

	return (
		<Flex
			as="span"
			justify="center"
			align="center"
			aria-hidden="true"
			className={cn(
				'relative shrink-0 overflow-hidden rounded-xs bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400',
				COVER_EDGE,
				className,
			)}
		>
			{picture || (
				// The disc grows with the sleeve. It is thin and pale, so a large one stays quiet.
				<Icon icon={<Disc3 />} className="size-[max(--spacing(5),35%)] stroke-1 opacity-60" />
			)}
		</Flex>
	)
}

/** The picture of a {@link CoverArt} in `box`, which the viewer raises. A cover with no picture has none. */
export function findCover(box: Element | null | undefined): HTMLImageElement | undefined {
	return box?.querySelector<HTMLImageElement>('img[data-cover]') ?? undefined
}
