'use client'

import { Disc3 } from 'lucide-react'
import Image from 'next/image'
import { useState } from 'react'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
import { COVER_EDGE } from './cover-edge'

/** Props for {@link CoverArt}. */
export type CoverArtProps = {
	/** The address of the picture. A record with no cover has none. */
	src?: string
	/** Whether the user picked the cover, which shows a ring around it. */
	picked?: boolean
	/** The size of the sleeve, such as `size-10`. */
	className?: string
	/** The cover is on screen when the page opens, so its picture loads before the others. */
	eager?: boolean
}

/**
 * The cover of a record beside its title, so it has no text of its own. A
 * record whose picture does not load shows an empty sleeve.
 */
export function CoverArt({ src, picked, className, eager = false }: CoverArtProps) {
	const [failed, setFailed] = useState<string>()

	return (
		<Flex
			as="span"
			justify="center"
			align="center"
			aria-hidden="true"
			className={cn(
				'relative shrink-0 overflow-hidden rounded-xs bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400',
				COVER_EDGE,
				picked && 'outline-2 outline-offset-2 outline-blue-600 dark:outline-blue-500',
				className,
			)}
		>
			{src === undefined || failed === src ? (
				// The disc grows with the sleeve. It is thin and pale, so a large one stays quiet.
				<Icon icon={<Disc3 />} className="size-[max(--spacing(5),35%)] stroke-1 opacity-60" />
			) : (
				// The archive holds small copies, so Next makes none of its own.
				<Image
					src={src}
					alt=""
					fill
					unoptimized
					loading={eager ? 'eager' : 'lazy'}
					fetchPriority={eager ? 'high' : undefined}
					// A picture drags alone, also in a link that does not. On a long press, iOS then lifts it
					// over the mark of the cover.
					draggable={false}
					className="object-cover"
					onError={() => setFailed(src)}
				/>
			)}
		</Flex>
	)
}
