import type { ReactNode } from 'react'
import { Heading } from 'ui/heading'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

type SectionProps = {
	title: ReactNode
	/** The state of the section, such as "You have 8 unused recovery codes." */
	description?: ReactNode
	/** The main control of the section. It shows under the content. */
	action?: ReactNode
	children?: ReactNode
}

/**
 * One part of a card of the account page, such as the passkeys: a title,
 * the content under it, and then an action.
 */
export function Section({ title, description, action, children }: SectionProps) {
	return (
		<Stack gap="md">
			<div>
				<Heading level={3} size="sm">
					{title}
				</Heading>
				{description && <Text tone="muted">{description}</Text>}
			</div>
			{children}
			{action && <Flex>{action}</Flex>}
		</Stack>
	)
}
