import type { RefObject } from 'react'
import { Button } from 'ui/button'
import { defineMessages, useIntl } from 'ui/primitives/intl'

/**
 * The kind of the button that mounts the instance of an example again.
 *
 * - `reset`: "Reset", for an example that changes its state, such as a close,
 *   a delete, or an edit. The button puts the example back in its first state.
 * - `replay`: "Replay", for an example that animates when it mounts. The button
 *   plays the animation again.
 */
export type Remount = 'reset' | 'replay'

const messages = defineMessages({
	reset: {
		id: 'docs.example.reset',
		defaultMessage: 'Reset',
		description:
			'The label of the button over an example that puts an example back in its first state, such as after a close or a delete.',
	},
	replay: {
		id: 'docs.example.replay',
		defaultMessage: 'Replay',
		description:
			'The label of the button over an example that plays the animation of an example again, such as the reveal of a chart.',
	},
})

/**
 * The button of the frame that mounts the instance again, with the label of
 * `kind`. A playground uses it as the Reset of its fields. Reset is red, and
 * Replay has the default color. It is a bare button outside the instance, so
 * Replay keeps the focus when the instance mounts again.
 */
export function RemountButton({
	kind,
	ref,
	hidden,
	onRemount,
}: {
	kind: Remount
	ref?: RefObject<HTMLButtonElement | null>
	hidden?: boolean
	onRemount: () => void
}) {
	const intl = useIntl()

	return (
		<Button
			ref={ref}
			hidden={hidden}
			variant="bare"
			color={kind === 'reset' ? 'red' : undefined}
			size="sm"
			onClick={onRemount}
		>
			{intl.formatMessage(messages[kind])}
		</Button>
	)
}
