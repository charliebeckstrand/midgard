'use client'

import { Disc3 } from 'lucide-react'
import Image from 'next/image'
import { useState } from 'react'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'

/** Props for {@link CoverArt}. */
export type CoverArtProps = {
	/** The address of the picture. */
	src: string
	/** The size of the sleeve, such as `size-10`. */
	className?: string
}

/**
 * The cover of a record beside its title, so it has no text of its own. A
 * record whose picture does not load shows an empty sleeve.
 */
export function CoverArt({ src, className }: CoverArtProps) {
	const [failed, setFailed] = useState<string | null>(null)

	return (
		<Flex
			as="span"
			justify="center"
			align="center"
			aria-hidden="true"
			className={cn(
				'relative shrink-0 overflow-hidden rounded-xs bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400',
				className,
			)}
		>
			{failed === src ? (
				<Icon icon={<Disc3 />} />
			) : (
				// The archive holds small copies, so Next makes none of its own.
				<Image
					src={src}
					alt=""
					fill
					unoptimized
					className="object-cover"
					onError={() => setFailed(src)}
				/>
			)}
		</Flex>
	)
}
