'use client'

import { useTransition } from 'react'
import { Button } from 'ui/button'
import { Heading } from 'ui/heading'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

const messages = defineMessages({
	title: {
		id: 'shared.error.title',
		defaultMessage: 'Something went wrong',
		description: 'The title of the page that shows when a page fails.',
	},
	body: {
		id: 'shared.error.body',
		defaultMessage: 'The page could not load.',
		description: 'The text under the title of the page that shows when a page fails.',
	},
	retry: {
		id: 'shared.error.retry',
		defaultMessage: 'Try again',
		description: 'The button that loads a failed page again.',
	},
})

/**
 * Page of an error that a page throws, such as a `GatewayError` when the
 * gateway does not answer. `retry` renders the page again on the server. A
 * loading indicator takes the place of the button text until the retry gives
 * the page, its loading state, or a new error.
 *
 * @remarks
 * Each app re-exports it as the default export of its `app/error.tsx`.
 */
export function ErrorPage({ retry }: { error: Error; retry: () => void }) {
	const intl = useIntl()

	// `retry` of Next refreshes the route in a transition, so this one stays
	// pending until the retry gives the page, its loading state, or a new error.
	const [retrying, startRetry] = useTransition()

	const label = intl.formatMessage(messages.retry)

	return (
		<Flex justify="center" align="center" className="min-h-dvh grow">
			<Stack align="center" gap="sm" className="px-4 text-center text-xl dark:text-white">
				<Heading className="text-3xl font-black">{intl.formatMessage(messages.title)}</Heading>
				<Text as="div" tone="muted" className="font-light">
					{intl.formatMessage(messages.body)}
				</Text>
				{/* The minimum width holds the button still at each density when the indicator replaces its text. */}
				<Button loading={retrying} className="min-w-28" onClick={() => startRetry(retry)}>
					{retrying ? <span className="sr-only">{label}</span> : label}
				</Button>
			</Stack>
		</Flex>
	)
}
