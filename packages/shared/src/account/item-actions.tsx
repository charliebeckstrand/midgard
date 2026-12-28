import type { ReactNode } from 'react'
import { Flex } from 'ui/structure/flex'

/**
 * The icon buttons at the end of a list item, such as edit and remove. Their
 * touch areas meet and do not overlap. Give `flush` buttons, so the last icon
 * ends at the end of the item. The padding of each button goes into the gap, so
 * the touch gap is the gap less two paddings.
 */
export function ItemActions({ children }: { children: ReactNode }) {
	return (
		<Flex gap="lg" className="density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]">
			{children}
		</Flex>
	)
}
