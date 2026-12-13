'use client'

import { useState } from 'react'
import { useIntl } from 'ui/primitives/intl'
import { sendVerificationEmail } from './account'
import { menuMessages } from './menu-messages'

/** Where sending a verification link stands. */
type Status = 'idle' | 'sending' | 'sent' | 'failed'

/** The label of each result of a send. */
const resultLabels = {
	sent: menuMessages.verifyMenuSent,
	failed: menuMessages.verifyMenuFailed,
} as const

/**
 * Sends a link to verify the email of the user, and tells the control that
 * sends it what to show.
 *
 * @returns `send`, which sends the link. `disabled` is true while the request
 * runs and after the link is sent, so a second press sends no second request,
 * which the gateway refuses. `result` is the label of the result after a send,
 * and `null` before it, when the control shows its own label.
 */
export function useSendVerification() {
	const intl = useIntl()

	const [status, setStatus] = useState<Status>('idle')

	function send() {
		setStatus('sending')

		sendVerificationEmail().then(
			() => setStatus('sent'),
			() => setStatus('failed'),
		)
	}

	return {
		send,
		disabled: status === 'sending' || status === 'sent',
		result:
			status === 'sent' || status === 'failed' ? intl.formatMessage(resultLabels[status]) : null,
	}
}
