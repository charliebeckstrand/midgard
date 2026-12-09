'use client'

import { announce } from '../../core/announcer'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/code'
import { CopyButton } from '../copy-button'

const messages = defineMessages({
	copyFailed: {
		id: 'ui.codeBlock.copyFailed',
		defaultMessage: 'Copy failed',
		description: 'Spoken when the copy button of a code block could not copy the code.',
	},
})

/**
 * The CopyButton of a `CodeBlock`, in a box of one code line. It copies
 * `text`, and announces "Copy failed" when the write is refused.
 *
 * @internal
 */
export function CodeBlockCopy({ text }: { text: string }) {
	const intl = useIntl()

	const slots = k()

	// After a refused write, the CopyButton stays at rest, and the rest glyph
	// also means "not copied yet". CodeBlock has no prop for the error, so the
	// block reports the failure itself.
	const announceCopyError = () => announce(intl.formatMessage(messages.copyFailed))

	return (
		<div className={slots.block.copy.line}>
			<CopyButton
				text={text}
				size="sm"
				className={slots.block.copy.button}
				onCopyError={announceCopyError}
			/>
		</div>
	)
}
