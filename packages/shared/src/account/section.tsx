import type { ReactNode } from 'react'
import { Alert } from 'ui/alert'
import { Heading } from 'ui/heading'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

type SectionProps = {
	title: ReactNode
	/** The state of the section, such as "You have 8 unused recovery codes." */
	description?: ReactNode
	/** The error of the last request of the section, if it failed. */
	error?: Error | null
	/** The main control of the section. It shows under the content. */
	action?: ReactNode
	children?: ReactNode
}

/**
 * One part of a card of the account page, such as the passkeys: a title,
 * the content under it, and then an action. An error shows between the content
 * and the action, next to the button that adds an item, also under a long list.
 */
export function Section({ title, description, error, action, children }: SectionProps) {
	return (
		<Stack gap="md">
			<div>
				<Heading level={3} size="sm">
					{title}
				</Heading>
				{description && <Text tone="muted">{description}</Text>}
			</div>

			{children}

			{error && <Alert severity="error" title={error.message} />}

			{action && <Flex>{action}</Flex>}
		</Stack>
	)
}
