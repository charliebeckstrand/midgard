import { useSyncExternalStore } from 'react'
import { Button } from 'ui/button'
import { Flex } from 'ui/flex'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { clearActions, getActions, getNoActions, subscribeActions } from './actions.ts'

const messages = defineMessages({
	actions: {
		id: 'docs.example.actions',
		defaultMessage: 'Actions',
		description:
			'The heading of the list under an example that shows each call of a callback of the example, such as onValueChange("Payment").',
	},
	clear: {
		id: 'docs.example.clearActions',
		defaultMessage: 'Clear',
		description: 'The button that empties the list of the calls of the callbacks of an example.',
	},
})

/**
 * The Actions of an example: the last calls of the callbacks that its page
 * gives to a component, newest first, such as `Tabs onValueChange("Payment")`.
 * It shows nothing until the first call. The list is a log that does not
 * speak each call, because a drag can call a callback on each frame.
 */
export function ExampleActions({ file }: { file: string }) {
	const intl = useIntl()

	const actions = useSyncExternalStore(subscribeActions, () => getActions(file), getNoActions)

	if (actions.length === 0) return null

	const label = intl.formatMessage(messages.actions)

	return (
		<div
			data-slot="example-actions"
			className="border-t border-zinc-200 px-4 py-2 dark:border-zinc-800"
		>
			<Flex align="center" justify="between" gap="sm">
				<span className="text-sm font-medium">{label}</span>
				<Button variant="plain" size="sm" onClick={() => clearActions(file)}>
					{intl.formatMessage(messages.clear)}
				</Button>
			</Flex>
			<ol
				role="log"
				aria-label={label}
				aria-live="off"
				className="max-h-32 overflow-y-auto font-mono text-xs/5 text-zinc-700 dark:text-zinc-300"
			>
				{actions.map(({ id, name, text }) => (
					<li key={id} className="wrap-anywhere">
						<span className="text-zinc-500 dark:text-zinc-400">{name}</span> {text}
					</li>
				))}
			</ol>
		</div>
	)
}
