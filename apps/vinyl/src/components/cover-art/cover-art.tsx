'use client'

import { Disc3 } from 'lucide-react'
import Image from 'next/image'
import { useState } from 'react'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'

/** Props for {@link CoverArt}. */
export type CoverArtProps = {
	/** The address of the picture. A record with no cover has none. */
	src?: string
	/** The size of the sleeve, such as `size-10`. */
	className?: string
	/** The cover is on screen when the page opens, so its picture loads before the others. */
	eager?: boolean
}

/**
 * The cover of a record beside its title, so it has no text of its own. A
 * record whose picture does not load shows an empty sleeve.
 */
export function CoverArt({ src, className, eager = false }: CoverArtProps) {
	const [failed, setFailed] = useState<string>()

	return (
		<Flex
			as="span"
			justify="center"
			align="center"
			aria-hidden="true"
			className={cn(
				'relative shrink-0 overflow-hidden rounded-xs bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400',
				// A thin edge, so a white cover does not run into a white page.
				'after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-zinc-950/10 after:ring-inset dark:after:ring-white/10',
				className,
			)}
		>
			{src === undefined || failed === src ? (
				<Icon icon={<Disc3 />} />
			) : (
				// The archive holds small copies, so Next makes none of its own.
				<Image
					src={src}
					alt=""
					fill
					unoptimized
					loading={eager ? 'eager' : 'lazy'}
					fetchPriority={eager ? 'high' : undefined}
					className="object-cover"
					onError={() => setFailed(src)}
				/>
			)}
		</Flex>
	)
}
