import type { ReactNode } from 'react'
import { Flex } from 'ui/structure/flex'

/**
 * The icon buttons at the end of a list item, such as edit and remove. Their
 * touch areas meet and do not overlap.
 */
export function ItemActions({ children }: { children: ReactNode }) {
	return (
		<Flex gap="xs" className="density-set-[0.5,0.75,1,1.25,1.5]/[--touch-target-gap-x]">
			{children}
		</Flex>
	)
}
