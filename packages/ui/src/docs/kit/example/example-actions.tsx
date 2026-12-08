import type { RefObject } from 'react'
import { useSyncExternalStore } from 'react'
import { Button } from 'ui/button'
import { cn } from 'ui/core'
import { useScrollRegion } from 'ui/hooks'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { focusFromInput } from '../../../primitives/focus/focus-from-input.ts'
import { sen } from '../../../recipes/kiso/index.ts'
import { clearActions, getNoActions, readActions, subscribeActions } from './example-action-log.ts'

const messages = defineMessages({
	actions: {
		id: 'docs.example.actions',
		defaultMessage: 'Actions',
		description:
			'The heading of the list under an example that shows each call of a callback of the example, such as onValueChange("Payment").',
	},
	none: {
		id: 'docs.example.noActions',
		defaultMessage: 'None',
		description:
			'The text in the list under an example before the first call of a callback of the example.',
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
 * while the debug tools run (`debug/debug.ts`), and on each load for a
 * Controlled example (`logsEachLoad`). The Actions show nothing until the
 * first call, and with `always` they show `None` and no Clear until then. The
 * list is a log that does not speak each call, because a drag can call a
 * callback on each frame. While the log overflows, it is a Tab stop, so a
 * keyboard can scroll it.
 *
 * A clear empties the log, so Clear goes from view: the Actions unmount, or
 * Clear becomes invisible. When Clear has the focus, the focus moves to `returnFocusTo`,
 * so it does not go to the `<body>`.
 */
export function ExampleActions({
	files,
	always = false,
	returnFocusTo,
}: {
	files: readonly string[]
	/** Shows the Actions before the first call, with `None` in the log. */
	always?: boolean
	/** The element after the Actions in the Tab order, which gets the focus of Clear after a clear. */
	returnFocusTo: RefObject<HTMLElement | null>
}) {
	const intl = useIntl()

	const actions = useSyncExternalStore(subscribeActions, () => readActions(files), getNoActions)

	// The log has its own role and name, so the hook adds only the Tab stop.
	const scrollRef = useScrollRegion()

	if (actions.length === 0 && !always) return null

	const label = intl.formatMessage(messages.actions)

	return (
		<div
			data-slot="example-actions"
			className="border-t border-zinc-200 px-4 py-2 dark:border-zinc-800"
		>
			<Flex align="center" justify="between" gap="sm">
				<span className="text-sm font-medium">{label}</span>
				{/* Clear shows only when the log holds a call. It keeps its space while
				    it is hidden, so the first call does not move the row. The negative margin
				    puts its edge at the edge of Reset and Replay in the header. */}
				<Button
					variant="bare"
					size="sm"
					className={cn('-me-2', actions.length === 0 && 'invisible')}
					onClick={(event) => {
						if (event.currentTarget === document.activeElement)
							focusFromInput(returnFocusTo.current)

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
				{actions.length === 0 ? (
					<p className="text-zinc-500 dark:text-zinc-400">{intl.formatMessage(messages.none)}</p>
				) : (
					<ol>
						{actions.map(({ id, name, text }) => (
							<li key={id} className="wrap-anywhere">
								<span className="text-zinc-500 dark:text-zinc-400">{name}</span> {text}
							</li>
						))}
					</ol>
				)}
			</div>
		</div>
	)
}
