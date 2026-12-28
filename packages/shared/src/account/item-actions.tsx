import type { ReactNode } from 'react'
import { Flex } from 'ui/structure/flex'

/**
 * The icon buttons at the end of a list item, such as edit and remove. Their
 * touch areas meet and do not overlap. Give `flush` buttons of
 * the size `sm`, so the last icon ends at the end of the item. The 4px padding of
 * each button goes into the gap, so the touch gap is the gap less 8px. The
 * least height is that of a `plain` button of that size, so the item keeps it.
 */
export function ItemActions({ children }: { children: ReactNode }) {
	return (
		<Flex gap="lg" className="min-h-8 density-set-[0,1,2,3,4]/[--touch-target-gap-x]">
			{children}
		</Flex>
	)
}
