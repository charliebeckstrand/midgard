import { useSyncExternalStore } from 'react'
import { Button } from 'ui/button'
import { cn } from 'ui/core'
import { Flex } from 'ui/flex'
import { useScrollRegion } from 'ui/hooks'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { sen } from '../../../recipes/kiso/index.ts'
import { clearActions, getNoActions, readActions, subscribeActions } from './example-action-log.ts'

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
 * and the modules of `pages` that it imports give to a component, newest
 * first, such as `Tabs onValueChange("Payment")`. The calls go to the Actions
 * only while the debug tools run (`debug/debug.ts`), so the Actions show
 * nothing until the first call under `?debug`. The list is a log that does not
 * speak each call, because a drag can call a callback on each frame. While the
 * log overflows, it is a Tab stop, so a keyboard can scroll it.
 */
export function ExampleActions({ files }: { files: readonly string[] }) {
	const intl = useIntl()

	const actions = useSyncExternalStore(subscribeActions, () => readActions(files), getNoActions)

	// The log has its own role and name, so the hook adds only the Tab stop.
	const scrollRef = useScrollRegion()

	if (actions.length === 0) return null

	const label = intl.formatMessage(messages.actions)

	return (
		<div
			data-slot="example-actions"
			className="border-t border-zinc-200 px-4 py-2 dark:border-zinc-800"
		>
			<Flex align="center" justify="between" gap="sm">
				<span className="text-sm font-medium">{label}</span>
				<Button
					variant="plain"
					size="sm"
					onClick={() => {
						for (const file of files) clearActions(file)
					}}
				>
					{intl.formatMessage(messages.clear)}
				</Button>
			</Flex>
			<div
				ref={scrollRef}
				role="log"
				aria-label={label}
				aria-live="off"
				className={cn(
					'max-h-32 overflow-y-auto font-mono text-xs/5 text-zinc-700 dark:text-zinc-300',
					sen.focus.inset,
				)}
			>
				<ol>
					{actions.map(({ id, name, text }) => (
						<li key={id} className="wrap-anywhere">
							<span className="text-zinc-500 dark:text-zinc-400">{name}</span> {text}
						</li>
					))}
				</ol>
			</div>
		</div>
	)
}
