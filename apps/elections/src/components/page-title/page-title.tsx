import type { ReactNode } from 'react'
import { Heading } from 'ui/heading'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import type { OfficeItem } from '../../utilities/trail'
import { OfficeSwitch } from '../office-switch'

/** Props for {@link PageTitle}. */
export type PageTitleProps = {
	heading: string
	items: readonly OfficeItem[]
	/** The value of the current item of the office switch. */
	value: string
	/** A control of the current view, at the end of the row of the office switch. */
	control?: ReactNode
}

/**
 * The title row of a page: the heading, and under it the office switch at
 * every width. The control of the view sits at the right side of the page. On
 * a row with no room for both, it goes under the office switch.
 */
export function PageTitle({ heading, items, value, control }: PageTitleProps) {
	return (
		<Stack gap="lg">
			<Heading level={1}>{heading}</Heading>

			<Flex wrap justify="between" gap="md">
				<OfficeSwitch items={items} value={value} />

				{control}
			</Flex>
		</Stack>
	)
}
