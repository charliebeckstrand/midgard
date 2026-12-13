'use client'

import type { ReactNode } from 'react'
import { useSendVerification } from 'shared/auth'
import { Button } from 'ui/button'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

/** Props for {@link VerifyEmailNote}. */
export type VerifyEmailNoteProps = {
	/** The line that asks the reader to verify their email, and tells why. */
	children: ReactNode
}

/**
 * A line that asks a reader with no verified email for the verification, and
 * a Send link button under it, which sends the link (`useSendVerification`).
 * After a press, the button shows the result, as Verify email in the menu
 * does. It stays off while the request runs and after the link is sent.
 */
export function VerifyEmailNote({ children }: VerifyEmailNoteProps) {
	const { send, disabled, result } = useSendVerification()

	return (
		<Stack gap="sm" align="start">
			<Text>{children}</Text>

			<Button variant="outline" size="sm" disabled={disabled} onClick={send}>
				{result ?? 'Send link'}
			</Button>
		</Stack>
	)
}
