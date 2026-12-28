import type { ReactNode } from 'react'
import { Flex } from 'ui/structure/flex'

/**
 * The icon buttons at the end of a list item, such as edit and remove. Their
 * touch areas meet and do not overlap. Give `flush` buttons, so the last icon
 * ends at the end of the item.
 */
export function ItemActions({ children }: { children: ReactNode }) {
	return (
		<Flex gap="lg" className="density-set-[2,3,4,5,6]/[--touch-target-gap-x]">
			{children}
		</Flex>
	)
}
