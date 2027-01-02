import type { ReactNode } from 'react'
import { Text } from 'ui/text'

/** Props for {@link SectionHeading}. */
type SectionHeadingProps = {
	as: 'h3' | 'h4'
	children: ReactNode
}

/**
 * The heading of a part of the list of an open album: a side, or the details. The space above it is
 * that of the part (`SECTION`), and the two are equal. The rows beside it have their own padding.
 */
export function SectionHeading({ as, children }: SectionHeadingProps) {
	return (
		<Text as={as} size="md" tone="muted" className="pb-1.5 font-medium">
			{children}
		</Text>
	)
}

/** The space above each part of the list but the first, which is that below its heading. */
export const SECTION = 'not-first:pt-1.5'
